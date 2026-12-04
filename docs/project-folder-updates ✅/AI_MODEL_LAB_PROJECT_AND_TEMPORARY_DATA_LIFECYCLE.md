# AI Model Lab — User Workflow & Temporary Data Lifecycle

**Status:** Architecture/documentation proposal only. This document does not claim that the AI Model Lab is implemented.

## 1. Product goal
Build a general-purpose, user-controlled ML workspace inspired by Teachable Machine. The first supported task is **supervised multi-class image classification**. It is not a fixed Cat-vs-Dog application.

Examples of user-created classes:
- Fruits: Apple, Banana, Orange
- Vehicles: Car, Bike, Bus
- Plant images: Healthy leaf, Diseased leaf

The user defines the project and its classes. The application must not hardcode class names.

## 2. User journey
1. User opens the AI Model Lab route.
2. If not authenticated, the existing login flow is shown. Guest access is not allowed.
3. Authenticated user creates a project: project name (required), description (optional), task type Image Classification (MVP only), learning mode Supervised Learning.
4. User creates dynamic classes within configured limits.
5. User uploads multiple images to each class from a phone or computer.
6. User reviews previews, labels, image counts, validation errors and class balance.
7. User selects recommended training settings.
8. User starts training and sees actual job status/progress.
9. User reviews evaluation metrics, including accuracy, loss and per-class metrics where available.
10. User tests unseen images and sees predicted class plus confidence.
11. User may provide the correct label as feedback.
12. User logs out; temporary project data and model artifacts are scheduled for deletion and the browser workspace is cleared.

## 3. Guided input experience
Every input should explain what is expected and show an example.

| Input | Placeholder / example | Validation |
|---|---|---|
| Project name | e.g. Fruit Recognition Model | Required; trim whitespace; configured length limit |
| Description | e.g. Identify apples, bananas and oranges from images. | Optional; configured length limit |
| Class name | e.g. Apple | Required; unique within project; configured count/name limits |
| Image upload | Choose images for Apple | Supported formats, file size, dimensions and per-class quota |
| Training epochs | Recommended default | Bounded server-side range |
| Validation split | Recommended default | Bounded server-side range |

The UI must show actionable validation messages before training. Do not silently discard images or rename user classes.

## 4. Temporary data: where it lives
Temporary does **not** mean the training server can never receive an image. Training needs access to uploaded bytes. The planned separation is:

| Data | Planned temporary location | Browser persistence |
|---|---|---|
| Project name/description/classes | Backend metadata store, scoped to an authenticated temporary session | No durable localStorage/IndexedDB copy |
| Original uploaded images | Private object storage, scoped by opaque session/project identifiers | Preview URLs only while workspace is open |
| Training/validation split and preprocessing cache | Ephemeral worker scratch space | None |
| Trained model/checkpoints | Private temporary artifact storage | No persistent public URL |
| Prediction results/feedback | Temporary session metadata | Cleared with the session |
| Authentication token | Existing authentication mechanism only | Follow existing auth-service security policy; never copy token into AI Lab records |

**Important:** The final provider (current database and private object-storage provider) must be confirmed during backend audit. This document does not select or provision a storage vendor.

Do not put image bytes, model files or secrets in Git, public frontend assets, public buckets, query strings or browser localStorage.

## 5. Logout and cleanup behaviour
Logout must be treated as a lifecycle operation, not merely a UI redirect.

Expected sequence:
1. Stop accepting new uploads/training requests for the session.
2. Mark the temporary session as ending/cleanup_pending on the backend.
3. Revoke or invalidate the active session using the existing auth flow.
4. Delete session-owned image objects, generated thumbnails, temporary datasets, checkpoints and model artifacts.
5. Delete or expire temporary project/class/image/run/prediction metadata according to the approved retention policy.
6. Clear browser memory, selected files, object URLs, previews, active project state and cached AI Lab responses.
7. Navigate to the public/login screen.
8. Record cleanup outcome without logging image contents, tokens or sensitive payloads.

Deletion can fail because of a network interruption or storage outage. Therefore:
- The backend must record cleanup as pending/failed and retry safely.
- Scheduled expiry cleanup must remove abandoned sessions when the browser closes without logging out.
- Temporary objects must have a storage lifecycle/TTL as a second safety net where supported.
- Do not tell the user cleanup succeeded until the backend confirms it.
- Never rely only on Angular component destruction or browser storage clearing to delete server-side data.

## 6. What happens on the next login?
For the temporary MVP, the expected behaviour is **a fresh, empty workspace**:
- No previous project appears in the project list.
- No old classes or uploaded images are restored.
- No old trained model is selectable.
- No previous prediction history is restored.
- A new session and project must be created.

This is intentional. Temporary mode is not model persistence or model version history.

If the user later wants to keep projects/models across logins, introduce a separate explicit **Saved Projects** retention mode. It must be opt-in, clearly explained, owner-scoped and backed by durable metadata/artifact retention. Do not quietly turn temporary projects into permanent records.

## 7. Isolation and security
- Require login before entering the Lab.
- Derive owner identity from a verified JWT/session on the backend; never trust a user_id supplied by Angular.
- Every project, class, image, training run, artifact and prediction lookup must enforce owner and session scope.
- Use private object storage and short-lived authorized access where needed.
- Validate actual image content/decoding, not only filename or browser MIME type.
- Enforce configurable file size, image dimension, class count, image count and storage quotas.
- Use generated storage keys; do not use user filenames as storage paths.
- Do not expose another user's project IDs, image URLs, model artifacts or predictions.
- A logout in one browser/session must not delete another active session's data unless account-wide cleanup is explicitly defined.

## 8. MVP boundaries
Included: authenticated workspace, project creation, dynamic user-defined classes, multiple image uploads per class, dataset review and validation, supervised image classification training, evaluation metrics, unseen-image predictions and confidence, temporary-session cleanup.

Not included: text/audio classification, object detection or segmentation, RAG/LLM/agents/n8n/voice, permanent model registry/version history, public model sharing/downloads, automatic chatbot action execution using the trained model, real ecommerce order/payment actions.

## 9. Planned integration boundaries
- **Angular-Ecommerce:** routes, guided forms, upload/review screens and training/prediction UI.
- **Existing Auth Service:** login, JWT, profile/session validation and logout. No new login system.
- **Assistant-Service:** future owner-scoped project/session APIs, upload orchestration, training job status and prediction APIs.
- **assistant-ml-pipeline:** isolated image-training module. Keep existing text-intent pipeline and artifact separate.
- **Object storage:** private temporary images and model artifacts, provider to be confirmed.
- **Database:** metadata only; schema must be inspected before proposing migrations.
- **Events/recommendations/cart services:** no changes required for the first image-classification MVP.

## 10. Implementation gates
Do not begin schema/API work until existing auth token claims/user identity, current database provider/schema/migration framework, private object storage/deletion capabilities, training runtime/resource limits/background-job options, and existing CI/test structure are verified.

Recommended stages:
1. Authenticated Angular workspace shell
2. Backend project/session ownership contract
3. Schema design and migration review
4. Dynamic class management
5. Secure multi-image upload and dataset review
6. Isolated image training and evaluation
7. Prediction and feedback
8. Logout cleanup, expiry retry and end-to-end regression

Each stage must use a feature branch, automated checks, PR review and production verification. Documentation alone does not implement any of these behaviours.
