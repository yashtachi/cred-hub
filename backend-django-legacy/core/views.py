from django.contrib.auth.models import User
from rest_framework import parsers, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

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
from .serializers import (
    AnnouncementSerializer,
    AttachmentSerializer,
    BestPracticeSerializer,
    CommentSerializer,
    DocumentSerializer,
    FAQSerializer,
    KnownIssueSerializer,
    MeSerializer,
    PayerSerializer,
    ProcessStepSerializer,
    QualityRuleSerializer,
    RepositoryDocumentSerializer,
    ReviewChecklistItemSerializer,
    TrainingMaterialSerializer,
    UpdateCreateSerializer,
    UpdateDetailSerializer,
    UpdateListSerializer,
)


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user).data)


class GoogleAuthView(APIView):
    """Exchanges a Google Identity Services credential (ID token) for our own JWT pair.

    Roles/organization are unaffected by auth method: existing users are matched by
    email, and brand-new Google sign-ins are provisioned as Agents in the first
    Organization on record (single-tenant demo assumption).
    """

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from django.conf import settings

        if not settings.GOOGLE_CLIENT_ID:
            return Response(
                {"error": "Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID to enable it."},
                status=501,
            )

        credential = request.data.get("credential")
        if not credential:
            return Response({"error": "Missing Google credential."}, status=400)

        try:
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token as google_id_token

            payload = google_id_token.verify_oauth2_token(
                credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID
            )
        except Exception:
            return Response({"error": "Invalid or expired Google credential."}, status=401)

        email = payload.get("email")
        if not email or not payload.get("email_verified", True):
            return Response({"error": "Google account has no verified email."}, status=400)

        user, created = User.objects.get_or_create(
            username=email,
            defaults={
                "email": email,
                "first_name": payload.get("given_name", ""),
                "last_name": payload.get("family_name", ""),
            },
        )
        if created:
            org = Organization.objects.first()
            if org is None:
                return Response({"error": "No organization exists yet to assign this account to."}, status=500)
            Profile.objects.create(user=user, organization=org, role="agent")

        refresh = RefreshToken.for_user(user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


class OrgScopedMixin:
    """Limits querysets to the requesting user's organization."""

    def org(self):
        return self.request.user.profile.organization


class CanPublishOrReadOnly(permissions.BasePermission):
    """Anyone in the org can read; only publish-capable roles (see Profile.can_publish) can write."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.profile.can_publish)


class PayerViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = PayerSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Payer.objects.filter(organization=self.org())

    @action(detail=True, methods=["get"])
    def updates(self, request, pk=None):
        payer = self.get_object()
        qs = payer.updates.all()
        if not request.user.profile.can_publish:
            qs = qs.filter(status="published")
        data = UpdateListSerializer(qs, many=True, context={"request": request}).data
        return Response(data)

    @action(detail=True, methods=["get"])
    def documents(self, request, pk=None):
        payer = self.get_object()
        data = DocumentSerializer(payer.documents.all(), many=True).data
        return Response(data)

    @action(detail=True, methods=["get"], url_path="known-issues")
    def known_issues(self, request, pk=None):
        payer = self.get_object()
        data = KnownIssueSerializer(payer.known_issues.all(), many=True).data
        return Response(data)


class UpdateViewSet(OrgScopedMixin, viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, CanPublishOrReadOnly]
    http_method_names = ["get", "post", "head", "options"]
    parser_classes = [parsers.JSONParser, parsers.MultiPartParser, parsers.FormParser]

    def get_queryset(self):
        qs = Update.objects.filter(payer__organization=self.org())
        if self.action in ("list",) and not self.request.user.profile.can_publish:
            qs = qs.filter(status="published")
        return qs

    def get_serializer_class(self):
        if self.action == "create":
            return UpdateCreateSerializer
        if self.action == "retrieve":
            return UpdateDetailSerializer
        return UpdateListSerializer

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.status == "draft" and not request.user.profile.can_publish:
            return Response({"detail": "Not found."}, status=404)
        # Mark as read the moment it's opened.
        ReadReceipt.objects.get_or_create(update=instance, user=request.user)
        serializer = UpdateDetailSerializer(instance, context={"request": request})
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def acknowledge(self, request, pk=None):
        update = self.get_object()
        Acknowledgement.objects.get_or_create(update=update, user=request.user)
        return Response({"status": "acknowledged"})

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        update = self.get_object()
        update.status = "published"
        update.save(update_fields=["status"])
        return Response(UpdateDetailSerializer(update, context={"request": request}).data)

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        update = self.get_object()
        if request.method == "POST":
            body = request.data.get("body", "").strip()
            if not body:
                return Response({"error": "Comment cannot be empty."}, status=400)
            comment = Comment.objects.create(update=update, user=request.user, body=body)
            return Response(CommentSerializer(comment).data, status=201)
        qs = update.comments.select_related("user__profile").all()
        return Response(CommentSerializer(qs, many=True).data)

    @action(
        detail=True,
        methods=["get", "post"],
        url_path="attachments",
        parser_classes=[parsers.MultiPartParser, parsers.FormParser],
    )
    def attachments(self, request, pk=None):
        update = self.get_object()
        if request.method == "POST":
            if not request.user.profile.can_publish:
                return Response({"error": "You do not have permission to attach files."}, status=403)
            files = request.FILES.getlist("files")
            if not files:
                return Response({"error": "No files provided."}, status=400)
            created = []
            for f in files:
                att = Attachment.objects.create(
                    update=update,
                    file=f,
                    filename=f.name,
                    content_type=f.content_type or "",
                    uploaded_by=request.user,
                )
                created.append(att)
            data = AttachmentSerializer(created, many=True, context={"request": request}).data
            return Response(data, status=201)
        data = AttachmentSerializer(update.attachments.all(), many=True, context={"request": request}).data
        return Response(data)


class ProcessStepViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = ProcessStepSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ProcessStep.objects.filter(organization=self.org())


class QualityRuleViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = QualityRuleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return QualityRule.objects.filter(organization=self.org())


class FAQViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = FAQSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = FAQ.objects.filter(organization=self.org())
        topic = self.request.query_params.get("topic")
        if topic:
            qs = qs.filter(topic=topic)
        return qs


class AnnouncementViewSet(OrgScopedMixin, viewsets.ModelViewSet):
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated, CanPublishOrReadOnly]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return Announcement.objects.filter(organization=self.org())

    def perform_create(self, serializer):
        serializer.save(organization=self.org(), created_by=self.request.user)


class RepositoryDocumentViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = RepositoryDocumentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = RepositoryDocument.objects.filter(organization=self.org())
        category = self.request.query_params.get("category")
        if category:
            qs = qs.filter(category=category)
        return qs


class ReviewChecklistItemViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = ReviewChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ReviewChecklistItem.objects.filter(organization=self.org())


class BestPracticeViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = BestPracticeSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return BestPractice.objects.filter(organization=self.org())


class TrainingMaterialViewSet(OrgScopedMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = TrainingMaterialSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return TrainingMaterial.objects.filter(organization=self.org())


class DashboardView(APIView):
    """Aggregate counts for the Home view stat strip."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        org = request.user.profile.organization
        updates = Update.objects.filter(payer__organization=org)
        if not request.user.profile.can_publish:
            updates = updates.filter(status="published")
        new_updates = updates.exclude(read_receipts__user=request.user).count()
        announcements = Announcement.objects.filter(organization=org).count()
        pending_ack = updates.filter(ack_required=True).exclude(acknowledgements__user=request.user).count()

        ack_required_qs = updates.filter(ack_required=True)
        total_members = org.members.count() or 1
        total_possible = ack_required_qs.count() * total_members
        total_acks = Acknowledgement.objects.filter(update__in=ack_required_qs).count()
        team_ack_rate = round((total_acks / total_possible) * 100) if total_possible else 100

        recent = updates.order_by("-created_at")[:6]

        return Response({
            "new_updates": new_updates,
            "announcements": announcements,
            "pending_ack": pending_ack,
            "team_ack_rate": team_ack_rate,
            "needs_attention": UpdateListSerializer(
                updates.filter(ack_required=True).order_by("-created_at")[:4],
                many=True, context={"request": request},
            ).data,
            "recent_activity": UpdateListSerializer(recent, many=True, context={"request": request}).data,
        })
