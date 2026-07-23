# This backend is no longer used

CredentialHub was migrated to a full Firebase backend (Firestore + Firebase Authentication +
Firebase Storage) — see the top-level `README.md` and the `firebase/` folder.

This Django REST API is kept here only for reference. It still works standalone if you want to
run it (see the original setup instructions further down in this folder), but the React frontend
in `frontend/` no longer talks to it — it talks to Firebase directly now.
