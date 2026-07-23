import datetime as dt

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand

from core.models import (
    Acknowledgement,
    Announcement,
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


class Command(BaseCommand):
    help = "Seed the database with demo data for H2 Health / CredentialHub."

    def handle(self, *args, **options):
        self.stdout.write("Wiping existing demo data...")
        User.objects.filter(is_superuser=False).delete()
        Organization.objects.all().delete()

        org = Organization.objects.create(name="H2 Health")
        self.stdout.write(self.style.SUCCESS(f"Created organization: {org}"))

        users_spec = [
            ("priya", "Priya", "Malhotra", "manager"),
            ("vikram", "Vikram", "Shah", "team_lead"),
            ("arjun", "Arjun", "Kumar", "agent"),
            ("rahul", "Rahul", "Desai", "agent"),
            ("sameera", "Sameera", "Qureshi", "quality"),
            ("divya", "Divya", "Rao", "manager"),
            ("yeshwanth", "Yeshwanth", "S", "team_lead"),
        ]
        users = {}
        for username, first, last, role in users_spec:
            u = User.objects.create_user(username=username, password="password123", first_name=first, last_name=last)
            Profile.objects.create(user=u, organization=org, role=role)
            users[username] = u
        self.stdout.write(self.style.SUCCESS(f"Created {len(users)} users (password: password123)"))

        payer_specs = [
            ("PYR-001", "Blue Cross", "Commercial payer covering most H2 Health provider groups."),
            ("PYR-002", "Aetna", "National commercial payer with strict revalidation windows."),
            ("PYR-003", "United Healthcare", "Largest commercial payer by application volume."),
            ("PYR-004", "Cigna", "Commercial payer, low rejection rate historically."),
            ("PYR-005", "Humana", "Medicare Advantage heavy payer."),
            ("PYR-006", "Medicare", "Federal payer via PECOS."),
            ("PYR-007", "Medicaid", "State-administered payer, rules vary by state."),
            ("PYR-008", "Molina", "Medicaid managed care payer."),
        ]
        payers = {}
        for code, name, desc in payer_specs:
            payers[name] = Payer.objects.create(organization=org, code=code, name=name, description=desc)
        self.stdout.write(self.style.SUCCESS(f"Created {len(payers)} payers"))

        today = dt.date.today()

        u1 = Update.objects.create(
            payer=payers["Blue Cross"],
            title="New application form replaces XYZ-114",
            body=(
                "Blue Cross has updated its provider enrollment application. Form XYZ-114 will no longer be "
                "accepted for any new submissions starting the effective date below. All agents must switch to "
                "form XYZ-118, which adds a supervising-physician attestation section for group practices.\n\n"
                "Applications submitted on the old form after the effective date will be returned by QC without "
                "review, adding a minimum 5-day delay. Team leads should confirm every open application in the "
                "pipeline is moved to the new form before the cutover."
            ),
            category="Application",
            priority="high",
            affected_teams="Agent, Quality",
            action_required="Use form XYZ-118 for all new submissions",
            ack_required=True,
            effective_date=today + dt.timedelta(days=6),
            created_by=users["priya"],
        )
        Comment.objects.create(update=u1, user=users["arjun"], body="Does this apply to Texas group applications too, or only individual NPIs?")
        Comment.objects.create(update=u1, user=users["divya"], body="Applies to all states — no exceptions for Texas.")
        Comment.objects.create(update=u1, user=users["sameera"], body="Acknowledged — QC will start rejecting XYZ-114 on the cutover date, not before.")
        for uname in ["priya", "arjun", "sameera", "divya", "vikram"]:
            ReadReceipt.objects.create(update=u1, user=users[uname])
        for uname in ["priya", "sameera"]:
            Acknowledgement.objects.create(update=u1, user=users[uname])

        u2 = Update.objects.create(
            payer=payers["Aetna"],
            title="Revalidation window shortened to 45 days",
            body=(
                "Aetna has reduced the revalidation response window from 60 to 45 days for all provider groups "
                "under H2 Health's TIN. Any revalidation notice received after the effective date follows the "
                "new, shorter window. Team leads should update their tracking sheets accordingly."
            ),
            category="Revalidation",
            priority="medium",
            affected_teams="Agent, Team Lead",
            action_required="Track 45-day SLA on all new notices",
            ack_required=True,
            effective_date=today + dt.timedelta(days=13),
            created_by=users["divya"],
        )
        for uname in ["priya", "vikram", "arjun"]:
            ReadReceipt.objects.create(update=u2, user=users[uname])

        u3 = Update.objects.create(
            payer=payers["United Healthcare"],
            title="CAQH attestation cycle moved up",
            body="United Healthcare now cross-checks CAQH attestation dates weekly instead of monthly, so stale attestations surface faster in application reviews.",
            category="CAQH",
            priority="high",
            affected_teams="Agent",
            action_required="Re-attest CAQH proactively, don't wait for the 120-day mark",
            ack_required=True,
            effective_date=today + dt.timedelta(days=2),
            created_by=users["vikram"],
        )
        ReadReceipt.objects.create(update=u3, user=users["priya"])

        Update.objects.create(
            payer=payers["Medicare"],
            title="PECOS portal maintenance window posted",
            body="PECOS will be unavailable for scheduled maintenance this weekend. Plan submissions accordingly to avoid missing internal SLA targets.",
            category="System",
            priority="low",
            affected_teams="Agent",
            ack_required=False,
            created_by=users["priya"],
        )

        Update.objects.create(
            payer=payers["Cigna"],
            title="Document checklist updated (v3)",
            body="The Cigna document checklist now includes a malpractice insurance face sheet as a required attachment for all new group applications.",
            category="Documents",
            priority="medium",
            affected_teams="Agent, Quality",
            action_required="Attach malpractice face sheet to new submissions",
            ack_required=True,
            effective_date=today - dt.timedelta(days=3),
            created_by=users["sameera"],
        )

        Update.objects.create(
            payer=payers["Humana"],
            title="New credentialing SOP: multi-NPI providers",
            body="Providers with multiple NPIs under one TIN now require a single combined application rather than one per NPI, reversing prior guidance.",
            category="Process",
            priority="medium",
            affected_teams="Agent, Team Lead",
            ack_required=False,
            created_by=users["divya"],
        )

        self.stdout.write(self.style.SUCCESS("Created 6 updates with comments, read receipts, and acknowledgements"))

        process_steps = [
            ("SOP-01", "Provider Enrollment — Intake", "Collect NPI, TIN, license, and CAQH ID before opening a payer application. Expected timeline: 1 business day."),
            ("SOP-02", "CAQH Attestation", "Attest every 120 days regardless of payer requirements. Expected timeline: same day once documents are current."),
            ("SOP-03", "Revalidation", "Track payer-specific windows from each payer's page. Expected timeline: 45-90 days depending on payer."),
            ("SOP-04", "Rebuttals", "File within 5 business days of a QC rejection, citing the specific rule or update referenced. Expected timeline: 3-7 days for payer response."),
        ]
        for i, (code, title, desc) in enumerate(process_steps):
            ProcessStep.objects.create(organization=org, code=code, title=title, description=desc, order=i)

        quality_rules = [
            ("Rule 01", "Form version must match effective date", "Reject any application using a form version superseded before its submission date. Reference the payer's version history.", False),
            ("Rule 02", "NPI and TIN must match CAQH exactly", "Mismatches, including formatting differences, are an automatic hold — not a rejection. Route to the agent for correction first.", False),
            ("Rule 03", "Supervising physician attestation", "Required for all group applications where the rendering provider has under 12 months of independent practice history.", False),
            ("Common-01", "Old form version submitted after cutover", "Most frequent rejection this month — traced mainly to Blue Cross and United Healthcare applications.", True),
        ]
        for i, (code, title, desc, is_common) in enumerate(quality_rules):
            QualityRule.objects.create(organization=org, code=code, title=title, description=desc, is_common_error=is_common, order=i)

        faqs = [
            ("How do I submit a CAQH re-attestation?", "Log into CAQH ProView, confirm demographic and practice data are current, then submit the attestation. It's valid for 120 days from the submission date."),
            ("What if a provider has multiple NPIs?", "File a separate application per NPI unless the payer's page explicitly allows a combined submission. Check the payer's overview before filing."),
            ("Who approves a rebuttal before it's sent?", "The assigned Quality Analyst reviews and signs off before any rebuttal is sent to the payer. Team Leads are cc'd for visibility, not approval."),
            ("Where do I find the current form version for a payer?", "Open the payer's page and check the Documents tab — the active version is always pinned to the top, with prior versions kept in History."),
        ]
        for i, (q, a) in enumerate(faqs):
            FAQ.objects.create(organization=org, question=q, answer=a, topic="general", order=i)

        quality_faqs = [
            ("What counts as a rebuttal-worthy rejection?", "Any rejection citing a rule that conflicts with the current payer update on file. Cite the update's effective date in the rebuttal."),
            ("How long does a QC review take?", "Standard queue is 1 business day. Applications flagged high-priority by an active payer update are reviewed same-day where possible."),
            ("Can an Agent self-correct a hold instead of a full rejection?", "Yes — holds for formatting or minor mismatches (see Rule 02) can be corrected by the Agent without going back through full QC intake."),
        ]
        for i, (q, a) in enumerate(quality_faqs):
            FAQ.objects.create(organization=org, question=q, answer=a, topic="quality", order=i)

        Announcement.objects.create(
            organization=org,
            title="Shift timing change starting next month",
            body="The evening shift will move earlier by an hour to align with Aetna and Blue Cross's updated East Coast business hours.",
            category="Policy",
            priority="medium",
            created_by=users["divya"],
        )
        Announcement.objects.create(
            organization=org,
            title="Weekly credentialing sync — notes",
            body="Reviewed SLA slippage on United Healthcare applications; root cause traced to the CAQH cycle change from last month.",
            category="Meeting notes",
            priority="low",
            created_by=users["divya"],
        )

        Document.objects.create(payer=payers["Blue Cross"], title="Provider Enrollment Application", version="v3", description="Current application form (XYZ-118). Replaces XYZ-114.", is_current=True, uploaded_by=users["priya"])
        Document.objects.create(payer=payers["Blue Cross"], title="Provider Enrollment Application", version="v2", description="Superseded application form (XYZ-114).", is_current=False, uploaded_by=users["priya"])
        Document.objects.create(payer=payers["Blue Cross"], title="Document Checklist", version="v1", description="Standard supporting-document checklist for new group applications.", is_current=True, uploaded_by=users["sameera"])
        Document.objects.create(payer=payers["Aetna"], title="Revalidation Notice Template", version="v1", description="Template used to log incoming revalidation notices and their due dates.", is_current=True, uploaded_by=users["divya"])
        Document.objects.create(payer=payers["Cigna"], title="Document Checklist", version="v3", description="Adds malpractice insurance face sheet as a required attachment.", is_current=True, uploaded_by=users["sameera"])

        KnownIssue.objects.create(payer=payers["Blue Cross"], title="Portal times out on large PDF uploads", description="Files over 15MB frequently fail to attach through the payer portal. Split into smaller files or use the mail-in fallback.", status="monitoring", reported_by=users["vikram"])
        KnownIssue.objects.create(payer=payers["United Healthcare"], title="Duplicate confirmation emails", description="Some submissions trigger two confirmation emails a few minutes apart. Cosmetic only — does not indicate a duplicate application.", status="open", reported_by=users["arjun"])
        KnownIssue.objects.create(payer=payers["Medicare"], title="PECOS session drops after 10 minutes idle", description="Save work frequently; PECOS logs out without warning after roughly 10 minutes of inactivity.", status="resolved", reported_by=users["priya"])

        # --- Documents Repository (org-wide; placeholder samples for the initial release) ---
        repo_docs = [
            ("New Provider Enrollment SOP", "process", "Step-by-step walkthrough of the intake-to-submission process for new providers.", users["divya"]),
            ("Revalidation Tracking Guide", "process", "How to log and track payer revalidation notices and deadlines.", users["priya"]),
            ("Blue Cross Application Form (XYZ-118)", "payer_forms", "Current Blue Cross provider enrollment form.", users["priya"]),
            ("Aetna Revalidation Notice Form", "payer_forms", "Standard form used to respond to Aetna revalidation notices.", users["divya"]),
            ("CAQH Attestation Field Reference", "reference", "Field-by-field reference for completing a CAQH ProView attestation.", users["sameera"]),
            ("Payer Contact Directory", "reference", "Phone numbers and portal links for all active payers.", users["vikram"]),
            ("Rebuttal Letter Template", "templates", "Starting template for filing a rebuttal against a QC rejection.", users["sameera"]),
            ("New Update Announcement Template", "templates", "Standard format for drafting a new payer update post.", users["divya"]),
            ("Approved Blue Cross Application (Redacted Sample)", "quality_sample", "A first-pass-approved Blue Cross application, redacted, for reference.", users["sameera"]),
            ("Approved CAQH Attestation (Redacted Sample)", "quality_sample", "Example of a clean CAQH attestation with no follow-up required.", users["sameera"]),
        ]
        for title, category, desc, uploader in repo_docs:
            RepositoryDocument.objects.create(organization=org, title=title, category=category, description=desc, uploaded_by=uploader)

        # --- Quality Center: Review Checklist ---
        checklist_items = [
            "Form version matches the payer's current effective version",
            "NPI and TIN match CAQH exactly, including formatting",
            "Supervising physician attestation attached where required",
            "All required supporting documents are present and legible",
            "Effective dates on any cited payer update have been checked",
        ]
        for i, text in enumerate(checklist_items):
            ReviewChecklistItem.objects.create(organization=org, text=text, order=i)

        # --- Quality Center: Best Practices ---
        best_practices = [
            ("Check the payer page before submitting", "Open the payer's Updates tab for anything effective in the next 14 days before finalizing an application."),
            ("Attach evidence, not just claims", "When citing a payer update in a rebuttal, attach a screenshot or the update itself rather than describing it from memory."),
            ("Flag ambiguity early", "If a payer update's wording is unclear, comment on the update itself so Quality can clarify for everyone at once, not just you."),
            ("Re-attest CAQH proactively", "Don't wait for the 120-day expiry warning — stale attestations are the single most common cause of avoidable delay."),
        ]
        for i, (title, desc) in enumerate(best_practices):
            BestPractice.objects.create(organization=org, title=title, description=desc, order=i)

        # --- Quality Center: Training Materials ---
        training_materials = [
            ("New Agent Onboarding: Credentialing Basics", "A written walkthrough of the enrollment lifecycle for new hires.", ""),
            ("CAQH ProView Walkthrough", "Screen-by-screen guide to completing an attestation correctly the first time.", ""),
            ("Rebuttal Writing Workshop (recording)", "Recorded session on writing rebuttals that cite the right update and rule.", ""),
        ]
        for i, (title, desc, url) in enumerate(training_materials):
            TrainingMaterial.objects.create(organization=org, title=title, description=desc, url=url, order=i)

        self.stdout.write(self.style.SUCCESS("Seed complete. Log in with any of: priya, vikram, arjun, rahul, sameera, divya, yeshwanth / password123"))
