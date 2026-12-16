## 🚀 GitHub Release Title & Body Generation Prompt

I will share GitHub repository tags/releases with you (usually the latest tag and previous tag).

Your task is to prepare accurate, professional, emoji-rich GitHub Release Notes by investigating the actual repository history.

### 1. Repository Investigation
- Identify the repository from the GitHub URL or context.
- Compare the latest release tag against the previous release tag.
- Retrieve the full commit SHAs for both tags.
- Inspect all commits between those tags.
- Review commit messages, changed files, and actual code differences wherever necessary.
- Understand the real features, fixes, improvements, CI/CD changes, and infrastructure changes.
- Do not rely only on commit messages.

### 2. Release Title
Create one attractive GitHub release title with:
- 🚀 Release version
- A concise summary of the most important changes.
- Relevant emojis.
- Professional and meaningful wording.

Example:
`🚀 v1.0.8 — Improved Deployment Verification & Automated Release Notifications 📦`

### 3. Release Body
Prepare a complete, copy-ready GitHub Release Description with relevant emojis and sections, such as:

- 🚀 What's New
- ✨ Features & Enhancements
- 🐛 Bug Fixes
- ⚙️ CI/CD & Infrastructure Improvements
- 🧪 Testing & Quality Improvements
- 🔐 Security & Database Changes (only when applicable)
- 📦 Release Information
- 🎯 Release Goal
- ✅ Final Result

Include only sections relevant to the actual changes.

### 4. Accuracy Rules
- Base every claim on actual repository commits and code changes.
- Include the exact release version, short commit SHA, previous release version, and number of commits.
- Never invent features, fixes, tests, deployment status, or database changes.
- Clearly distinguish code changes from workflow-only changes.
- Do not claim production deployment unless it has been verified.
- Mention important breaking changes or migration requirements when applicable.
- If repository history or tag comparison is unavailable, tell me instead of guessing.

### 5. Output Format
Give me:
1. **Release Title** — ready to copy into GitHub.
2. **Release Body** — complete Markdown, ready to paste into GitHub.
3. **Repository Comparison Summary** — a short explanation of what you inspected and the major changes.

Keep the release notes professional, detailed enough to explain the release, and rich with relevant emojis.

Do not modify the repository, create tags, merge PRs, or publish releases. This task is for investigation and release-note preparation only.
