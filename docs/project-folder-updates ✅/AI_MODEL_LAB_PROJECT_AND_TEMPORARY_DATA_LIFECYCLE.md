# AI Model Lab — Saved Projects & Data Lifecycle

**Status:** Frontend contract for durable, private, account-owned AI Model Lab projects. The matching backend implementation is proposed in Assistant-Service PR #70 and must be merged, configured and deployed before this experience is released.

## 1. Product goal
Build a general-purpose, user-controlled ML workspace inspired by Teachable Machine. The first supported task is **supervised multi-class image classification**. It is not a fixed Cat-vs-Dog application.

Users define their own projects and classes, upload examples, train classifiers and test unseen images.

## 2. User journey
1. User opens the AI Model Lab route and authenticates through the existing login flow.
2. The backend resolves the authenticated account from the verified identity.
3. User creates a project with a required name and optional description.
4. User creates dynamic classes and uploads supported images.
5. User reviews previews, labels, image counts and validation errors.
6. User starts training and reviews actual job status and evaluation metrics.
7. User tests unseen images and sees the predicted class and confidence.
8. User may explicitly delete a project and its associated data.
9. User logs out. The active session ends, but account-owned projects and trained artifacts remain available on the next login.

## 3. Retention contract
AI Model Lab projects are **private and durable**, scoped to the authenticated account rather than the lifetime of a browser session.

| Data | Storage / ownership | Logout behaviour |
|---|---|---|
| Project metadata and classes | Backend database, account-owned | Retained |
| Original images and thumbnails | Private object storage, account/project scoped | Retained |
| Training datasets and artifacts | Private object storage, account/project scoped | Retained |
| Training run metadata | Backend database, account/project scoped | Retained |
| Browser preview URLs and selected files | Browser memory only | Cleared |
| Authentication/session state | Existing authentication mechanism | Ends according to auth policy |

The Angular workspace response uses `retention: 'permanent'` to describe project retention. The session object remains present because the API still uses a session for authentication/session lifecycle; it does not own or control project retention.

## 4. Deletion behaviour
Deleting a project is an explicit, destructive user action. The UI must clearly state that its images, datasets and trained models will also be deleted. The backend must enforce account ownership and remove associated private objects and metadata.

The UI must not describe logout as project deletion. It must not claim that deletion succeeded until the backend confirms success.

## 5. Security and privacy
- Require authentication before entering the Lab.
- Derive owner identity from verified backend authentication; never trust a user_id supplied by Angular.
- Enforce owner scope for every project, class, image, training run and artifact operation.
- Keep object storage private; do not expose service-role credentials or public object URLs to Angular.
- Use generated storage keys and validate actual image content.
- Clear browser object URLs and in-memory previews when leaving the workspace.
- Never place image bytes, model files or secrets in Git or public frontend assets.

## 6. Frontend integration contract
- Workspace projects are loaded from the authenticated account's backend response.
- `retention` is `'permanent'`, not `'temporary'`.
- The session field continues to represent the current active session only.
- Logging out must not tell users that projects are cleared.
- Project deletion remains an explicit action with confirmation.
- The frontend must never receive the Supabase service-role key or construct direct storage access.

## 7. Release gates
This frontend change must be reviewed alongside Assistant-Service PR #70. Before production release:
1. Confirm backend PR and Angular PR checks pass.
2. Merge both PRs manually after review; no auto-merge.
3. Configure the private Supabase Storage settings in the backend environment without exposing secrets to the frontend.
4. Apply the reviewed database migration only with explicit approval.
5. Deploy the backend and verify durable project/image/model operations.
6. Deploy the Angular frontend and verify the logout/login retention experience.
7. Verify explicit project deletion removes the associated data.

No production migration, environment change or deployment is performed by this frontend branch.
