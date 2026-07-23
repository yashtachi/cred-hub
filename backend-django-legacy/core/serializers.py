from django.contrib.auth.models import User
from rest_framework import serializers

from .models import (
    Acknowledgement,
    Announcement,
    Attachment,
    BestPractice,
    Comment,
    Document,
    FAQ,
    KnownIssue,
    Payer,
    ProcessStep,
    Profile,
    QualityRule,
    ReadReceipt,
    RepositoryDocument,
    ReviewChecklistItem,
    TrainingMaterial,
    Update,
)


class MeSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source="profile.role", read_only=True)
    organization = serializers.CharField(source="profile.organization.name", read_only=True)
    display_name = serializers.CharField(source="profile.display_name", read_only=True)
    initials = serializers.CharField(source="profile.initials", read_only=True)
    can_publish = serializers.BooleanField(source="profile.can_publish", read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "role", "organization", "display_name", "initials", "can_publish"]


class PayerSerializer(serializers.ModelSerializer):
    open_updates = serializers.SerializerMethodField()
    ack_rate = serializers.SerializerMethodField()

    class Meta:
        model = Payer
        fields = ["id", "code", "name", "description", "open_updates", "ack_rate"]

    def get_open_updates(self, obj):
        return obj.updates.filter(ack_required=True).count()

    def get_ack_rate(self, obj):
        total_members = obj.organization.members.count() or 1
        updates = obj.updates.filter(ack_required=True)
        if not updates.exists():
            return 100
        total_possible = updates.count() * total_members
        total_acks = Acknowledgement.objects.filter(update__in=updates).count()
        return round((total_acks / total_possible) * 100) if total_possible else 100


class CommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="user.profile.display_name", read_only=True)
    author_role = serializers.CharField(source="user.profile.role", read_only=True)
    author_initials = serializers.CharField(source="user.profile.initials", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "body", "created_at", "author_name", "author_role", "author_initials"]
        read_only_fields = ["id", "created_at"]


class AttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.profile.display_name", read_only=True, default="")
    file = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ["id", "file", "filename", "content_type", "is_image", "uploaded_by_name", "uploaded_at"]

    def get_file(self, obj):
        request = self.context.get("request")
        url = obj.file.url
        return request.build_absolute_uri(url) if request else url


class UpdateListSerializer(serializers.ModelSerializer):
    payer_name = serializers.CharField(source="payer.name", read_only=True)
    payer_code = serializers.CharField(source="payer.code", read_only=True)
    seen_count = serializers.SerializerMethodField()
    is_acknowledged = serializers.SerializerMethodField()
    attachment_count = serializers.SerializerMethodField()

    class Meta:
        model = Update
        fields = [
            "id", "payer", "payer_name", "payer_code", "title", "body", "category",
            "priority", "status", "affected_teams", "action_required", "ack_required",
            "effective_date", "expiry_date", "created_at", "seen_count", "is_acknowledged",
            "attachment_count",
        ]

    def get_seen_count(self, obj):
        return obj.read_receipts.count()

    def get_is_acknowledged(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return obj.acknowledgements.filter(user=request.user).exists()

    def get_attachment_count(self, obj):
        return obj.attachments.count()


class UpdateDetailSerializer(UpdateListSerializer):
    comments = CommentSerializer(many=True, read_only=True)
    attachments = AttachmentSerializer(many=True, read_only=True)
    total_members = serializers.SerializerMethodField()
    read_by = serializers.SerializerMethodField()
    not_read_by = serializers.SerializerMethodField()
    supersedes_title = serializers.CharField(source="supersedes.title", read_only=True, default=None)
    created_by_name = serializers.CharField(source="created_by.profile.display_name", read_only=True, default="")

    class Meta(UpdateListSerializer.Meta):
        fields = UpdateListSerializer.Meta.fields + [
            "comments", "attachments", "total_members", "read_by", "not_read_by",
            "supersedes_title", "created_by_name",
        ]

    def get_total_members(self, obj):
        return obj.payer.organization.members.count()

    def get_read_by(self, obj):
        return [
            {"name": rr.user.profile.display_name, "role": rr.user.profile.role}
            for rr in obj.read_receipts.select_related("user__profile").all()[:8]
        ]

    def get_not_read_by(self, obj):
        seen_ids = obj.read_receipts.values_list("user_id", flat=True)
        members = obj.payer.organization.members.exclude(user_id__in=seen_ids).select_related("user")[:8]
        return [{"name": m.display_name, "role": m.role} for m in members]


class UpdateCreateSerializer(serializers.ModelSerializer):
    """Used only for creating new updates; restricted to publish-capable roles in the view."""

    class Meta:
        model = Update
        fields = [
            "id", "payer", "title", "body", "category", "priority", "status",
            "affected_teams", "action_required", "ack_required",
            "effective_date", "expiry_date", "supersedes",
        ]


class ProcessStepSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProcessStep
        fields = ["id", "code", "title", "description", "order"]


class QualityRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = QualityRule
        fields = ["id", "code", "title", "description", "is_common_error", "order"]


class FAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "topic", "order"]


class AnnouncementSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="created_by.profile.display_name", read_only=True, default="")

    class Meta:
        model = Announcement
        fields = ["id", "title", "body", "category", "priority", "created_at", "author_name"]
        read_only_fields = ["id", "created_at", "author_name"]


class DocumentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.profile.display_name", read_only=True, default="")

    class Meta:
        model = Document
        fields = ["id", "payer", "title", "version", "description", "is_current", "uploaded_by_name", "uploaded_at"]
        read_only_fields = ["id", "uploaded_by_name", "uploaded_at"]


class KnownIssueSerializer(serializers.ModelSerializer):
    reported_by_name = serializers.CharField(source="reported_by.profile.display_name", read_only=True, default="")

    class Meta:
        model = KnownIssue
        fields = ["id", "payer", "title", "description", "status", "reported_by_name", "created_at"]
        read_only_fields = ["id", "reported_by_name", "created_at"]


class RepositoryDocumentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.profile.display_name", read_only=True, default="")
    file = serializers.SerializerMethodField()
    is_sample = serializers.SerializerMethodField()
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = RepositoryDocument
        fields = [
            "id", "title", "category", "category_label", "description", "file",
            "is_sample", "uploaded_by_name", "uploaded_at",
        ]

    def get_file(self, obj):
        if not obj.file:
            return None
        request = self.context.get("request")
        url = obj.file.url
        return request.build_absolute_uri(url) if request else url

    def get_is_sample(self, obj):
        return not bool(obj.file)


class ReviewChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReviewChecklistItem
        fields = ["id", "text", "order"]


class BestPracticeSerializer(serializers.ModelSerializer):
    class Meta:
        model = BestPractice
        fields = ["id", "title", "description", "order"]


class TrainingMaterialSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrainingMaterial
        fields = ["id", "title", "description", "url", "order"]
