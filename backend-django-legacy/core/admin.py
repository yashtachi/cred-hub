from django.contrib import admin

from .models import (
    Acknowledgement,
    Announcement,
    Attachment,
    BestPractice,
    Comment,
    Document,
    FAQ,
    KnownIssue,
    Organization,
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

admin.site.register(Organization)
admin.site.register(Profile)
admin.site.register(Payer)
admin.site.register(Update)
admin.site.register(Attachment)
admin.site.register(ReadReceipt)
admin.site.register(Acknowledgement)
admin.site.register(Comment)
admin.site.register(ProcessStep)
admin.site.register(QualityRule)
admin.site.register(FAQ)
admin.site.register(Announcement)
admin.site.register(Document)
admin.site.register(KnownIssue)
admin.site.register(RepositoryDocument)
admin.site.register(ReviewChecklistItem)
admin.site.register(BestPractice)
admin.site.register(TrainingMaterial)
