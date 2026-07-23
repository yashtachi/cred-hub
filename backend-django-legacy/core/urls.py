from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("payers", views.PayerViewSet, basename="payer")
router.register("updates", views.UpdateViewSet, basename="update")
router.register("process-steps", views.ProcessStepViewSet, basename="process-step")
router.register("quality-rules", views.QualityRuleViewSet, basename="quality-rule")
router.register("faqs", views.FAQViewSet, basename="faq")
router.register("announcements", views.AnnouncementViewSet, basename="announcement")
router.register("repository-documents", views.RepositoryDocumentViewSet, basename="repository-document")
router.register("checklist-items", views.ReviewChecklistItemViewSet, basename="checklist-item")
router.register("best-practices", views.BestPracticeViewSet, basename="best-practice")
router.register("training-materials", views.TrainingMaterialViewSet, basename="training-material")

urlpatterns = [
    path("me/", views.MeView.as_view(), name="me"),
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("auth/google/", views.GoogleAuthView.as_view(), name="google-auth"),
    path("", include(router.urls)),
]
