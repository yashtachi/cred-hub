from django.conf import settings
from django.db import models


class Organization(models.Model):
    name = models.CharField(max_length=120)

    def __str__(self):
        return self.name


class Profile(models.Model):
    ROLE_CHOICES = [
        ("admin", "Organization Admin"),
        ("manager", "Manager"),
        ("team_lead", "Team Lead"),
        ("agent", "Agent"),
        ("quality", "Quality Analyst"),
    ]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="members")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="agent")

    def __str__(self):
        return f"{self.user.username} ({self.role})"

    @property
    def display_name(self):
        return self.user.get_full_name() or self.user.username

    @property
    def initials(self):
        name = self.display_name
        parts = name.split()
        if len(parts) >= 2:
            return (parts[0][0] + parts[1][0]).upper()
        return name[:2].upper()

    @property
    def can_publish(self):
        """Managers, team leads, admins, and quality can author updates/announcements. Agents cannot."""
        return self.role in ("admin", "manager", "team_lead", "quality")


class Payer(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="payers")
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


PRIORITY_CHOICES = [
    ("high", "High"),
    ("medium", "Medium"),
    ("low", "Low"),
]

UPDATE_STATUS_CHOICES = [
    ("draft", "Draft"),
    ("published", "Published"),
]


class Update(models.Model):
    """A payer update / knowledge-base article, the core content type."""

    payer = models.ForeignKey(Payer, on_delete=models.CASCADE, related_name="updates")
    title = models.CharField(max_length=200)
    body = models.TextField(help_text="Rich-text HTML from the update editor.")
    category = models.CharField(max_length=80, blank=True)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default="medium")
    status = models.CharField(max_length=10, choices=UPDATE_STATUS_CHOICES, default="published")

    # Impact Matrix fields
    affected_teams = models.CharField(max_length=200, blank=True, help_text="Comma-separated, e.g. 'Agent, Quality'")
    action_required = models.CharField(max_length=200, blank=True)
    ack_required = models.BooleanField(default=False)
    effective_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    supersedes = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="superseded_by")

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="updates_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.payer.name} — {self.title}"


def attachment_upload_path(instance, filename):
    return f"attachments/update_{instance.update_id}/{filename}"


class Attachment(models.Model):
    """A file (screenshot, PDF, Word doc, etc.) attached as supporting evidence to an update."""

    update = models.ForeignKey(Update, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(upload_to=attachment_upload_path)
    filename = models.CharField(max_length=255, blank=True)
    content_type = models.CharField(max_length=100, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="attachments_uploaded")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at"]

    @property
    def is_image(self):
        return self.content_type.startswith("image/")

    def __str__(self):
        return self.filename or self.file.name


class ReadReceipt(models.Model):
    update = models.ForeignKey(Update, on_delete=models.CASCADE, related_name="read_receipts")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="read_receipts")
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("update", "user")


class Acknowledgement(models.Model):
    update = models.ForeignKey(Update, on_delete=models.CASCADE, related_name="acknowledgements")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="acknowledgements")
    acknowledged_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("update", "user")


class Comment(models.Model):
    update = models.ForeignKey(Update, on_delete=models.CASCADE, related_name="comments")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="comments")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class ProcessStep(models.Model):
    """General process / SOP entries."""

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="process_steps")
    code = models.CharField(max_length=20)
    title = models.CharField(max_length=150)
    description = models.TextField()
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return f"{self.code} — {self.title}"


class QualityRule(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="quality_rules")
    code = models.CharField(max_length=20)
    title = models.CharField(max_length=150)
    description = models.TextField()
    is_common_error = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return f"{self.code} — {self.title}"


class FAQ(models.Model):
    TOPIC_CHOICES = [
        ("general", "General"),
        ("quality", "Quality"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="faqs")
    question = models.CharField(max_length=250)
    answer = models.TextField()
    topic = models.CharField(max_length=10, choices=TOPIC_CHOICES, default="general")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.question


class Document(models.Model):
    """Per-payer document metadata (Documents tab on a payer page)."""

    payer = models.ForeignKey(Payer, on_delete=models.CASCADE, related_name="documents")
    title = models.CharField(max_length=200)
    version = models.CharField(max_length=20, default="v1")
    description = models.TextField(blank=True)
    is_current = models.BooleanField(default=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="documents_uploaded")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self):
        return f"{self.payer.name} — {self.title} ({self.version})"


class KnownIssue(models.Model):
    STATUS_CHOICES = [
        ("open", "Open"),
        ("monitoring", "Monitoring"),
        ("resolved", "Resolved"),
    ]

    payer = models.ForeignKey(Payer, on_delete=models.CASCADE, related_name="known_issues")
    title = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default="open")
    reported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="issues_reported")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.payer.name} — {self.title}"


class RepositoryDocument(models.Model):
    """Org-wide Documents Repository: payer forms, process docs, templates, reference files,
    and quality-approved samples. Supports placeholder entries with no attached file yet."""

    CATEGORY_CHOICES = [
        ("process", "Process Documents"),
        ("payer_forms", "Payer Forms"),
        ("reference", "Reference Files"),
        ("templates", "Templates"),
        ("quality_sample", "Sample Approved Documents"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="repository_documents")
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default="reference")
    description = models.TextField(blank=True)
    file = models.FileField(upload_to="repository/%Y/%m/", blank=True, null=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="repo_documents_uploaded")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["category", "title"]

    def __str__(self):
        return f"{self.title} ({self.get_category_display()})"


class ReviewChecklistItem(models.Model):
    """Quality Center: Review Checklist tab."""

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="checklist_items")
    text = models.CharField(max_length=300)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.text


class BestPractice(models.Model):
    """Quality Center: Best Practices tab."""

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="best_practices")
    title = models.CharField(max_length=200)
    description = models.TextField()
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.title


class TrainingMaterial(models.Model):
    """Quality Center: Training Materials tab."""

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="training_materials")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    url = models.URLField(blank=True, help_text="Optional external link (video, doc, etc.)")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.title


class Announcement(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="announcements")
    title = models.CharField(max_length=200)
    body = models.TextField()
    category = models.CharField(max_length=80, blank=True)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default="low")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="announcements_created")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title
