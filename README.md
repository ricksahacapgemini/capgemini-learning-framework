# Capgemini Learning Framework

A responsive dashboard for tracking Level 0 through Level 5 certification counts across Architect, Business Analysis, Industry, Cloud, AI, Claude, Ocean, Agile, and Engagement Management.

## Live framework

Open the [Capgemini Learning Framework](https://ricksahacapgemini.github.io/capgemini-learning-framework/) from anywhere. Counts are stored in the browser and do not sync across devices.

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

- Set the latest count directly by learning area and level without entering personal details; saving replaces the previous manual count.
- Optionally record individual certifications by person, certification name, and level.
- Review all six level counts and the category total on each dashboard card.
- A saved manual count is authoritative for that level; otherwise the dashboard counts individual records.
- Category and overall totals sum Levels 0–5; unassigned legacy counts are shown separately.
- Select a learning-area card to filter individual records.
- In **Individual records**, choose **Import Excel** to add people from an `.xlsx` workbook. The first worksheet row must contain headers; map the employee and level columns, then map a learning-area column or choose a default area for all rows. A certification column is optional. Valid rows are appended, existing records are kept, and duplicate records are skipped. Imported names are stored in the current browser and are not shared with other visitors.
- Counts are saved in the current browser's local storage. The app requests persistent browser storage where supported, but browser data can still be cleared and is not synced to an account or other devices.
- Use **Download backup** to save a JSON copy somewhere safe, such as OneDrive. Use **Restore backup** to load it again; restoring replaces the data in the current browser.
