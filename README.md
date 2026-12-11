# Capgemini Learning Framework

A responsive dashboard for tracking Level 0 through Level 5 certification counts across Architect, Business Analysis, Industry, Cloud, AI, Claude, Ocean, Agile, and Engagement Management.

## Live framework

Open the [Capgemini Learning Framework](https://ricksahacapgemini.github.io/capgemini-learning-framework/) from anywhere. The dashboard reads the shared aggregate counts for every visitor.

## Run locally

Install Node.js 18+ first, then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build:

```bash
npm run build
npm run preview
```

## Certification tracking

- Authorized GitHub editors update the aggregate counts in the [public data repository](https://github.com/ricksahacapgemini/capgemini-learning-framework-data); the dashboard refreshes the shared values every 60 seconds and when a visitor returns to the page. GitHub's public API cache may delay newly committed counts by up to about one minute. Viewing does not require GitHub sign-in.
- Select **Generate Report** to download a Word document with a summary and the shared counts by learning area and level. The report contains aggregate counts only; individual browser records are excluded.
- Users who need edit access can enter their GitHub username under **Request edit access**. The button opens a prefilled email to Rick; the requester must review and send it, and access is granted manually after approval.
- The data repository is public. Publish only aggregate counts approved for internet-wide visibility. Do not add employee names, IDs, certification names, or other personal or confidential information.
- Optionally record individual certifications by person, certification name, and level.
- Review all six level counts and the category total on each dashboard card.
- Published shared counts are authoritative for the dashboard. Individual records do not change the shared totals.
- Category and overall totals sum Levels 0–5; unassigned legacy counts are shown separately.
- Select a learning-area card to filter individual records.
- In **Individual records**, choose **Import Excel** to add people from an `.xlsx` workbook. The first worksheet row must contain headers; map the employee and level columns, then map a learning-area column or choose a default area for all rows. A certification column is optional. Valid rows are appended, existing records are kept, and duplicate records are skipped. Imported names and individual records remain in the current browser and are not shared.
- Individual records and fallback local data are saved in the current browser's local storage. The app requests persistent browser storage where supported, but browser data can still be cleared and is not synced to an account or other devices.

Existing browser data is not automatically copied into the shared repository. Authorized GitHub editors maintain the published aggregate counts there; individual records remain local.
