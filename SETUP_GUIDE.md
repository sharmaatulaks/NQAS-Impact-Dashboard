# Setup Guide: Connecting NQAS Google Sheet (Private on Google Drive)

Your Google Form responses stay **100% private in Google Drive**. Follow these steps once to link your response spreadsheet to the online dashboard:

---

## Step 1: Open Apps Script Inside Your Google Sheet
1. Open your Google Sheet:
   `https://docs.google.com/spreadsheets/d/1zjHCpf41eXYooM-AuTGMQCzXSqXT-Jf3OjQ_Xz087TM/edit`
2. In the top menu, click **Extensions → Apps Script**.
3. Delete any starter code (`function myFunction() {}`) in `Code.gs`.
4. Copy the entire contents of `apps-script/Code.gs` from this folder and paste it into `Code.gs`.
5. Click the **Save** icon (`Ctrl+S`) and name the project **`NQAS Impact API`**.

*(Optional Security Tip: To use a custom refresh password in Apps Script instead of `Admin@2026`, open **Project Settings (gear icon) → Script Properties → Add script property**: `NQAS_ADMIN_SECRET` = `<your secret>`, and match it inside the Dashboard's **Sheet Settings**.)*

---

## Step 2: Deploy as a Web App
1. Click **Deploy → New deployment** (top-right blue button in Apps Script).
2. Next to **Select type**, click the gear icon and choose **Web app**.
3. Set:
   - **Description:** `NQAS Snapshot API v1`
   - **Execute as:** `Me` *(your Google account)*
   - **Who has access:** `Anyone` *(only serves the non-text cached snapshot for public dashboard reads; raw sheet rows & written feedback stay private)*
4. Click **Deploy**.
5. When prompted **Authorize access**, click **Review permissions** → choose your Google account → if you see *"Google hasn't verified this app"*, click **Advanced → Go to NQAS Impact API (unsafe) → Allow**.
6. Copy the **Web App URL** ending in `/exec` (example: `https://script.google.com/macros/s/AKfy.../exec`).

---

## Step 3: Connect the URL to Your Online Dashboard
- **Option A (Quick Test in Browser):**
  1. Open `index.html`, click **Admin Login** (`admin` / `Admin@2026`).
  2. Click **Sheet Settings**, paste your `/exec` Web App URL, and click **Save & Refresh from Google Sheet**.
- **Option B (Permanent for Public / GitHub Pages Visitors):**
  1. Open `index.html` and paste your `/exec` Web App URL into `DEFAULT_WEBAPP_URL` near the start of `<script>` (or share the URL with me and I will wire & push it to a GitHub repo for you).
  2. Push `index.html` only to GitHub Pages (never upload `Code.gs` secrets or Excel exports).

---

## How Ongoing Updates Work
- **Zero Unnecessary Load:** Whenever visitors open the online link, it reads only the pre-saved `_Dashboard_Snapshot` tab/cache—never re-scanning raw form rows.
- **When New Form Entries Arrive:** Sign in as **Admin** and click **Refresh Data from Sheet** (`header button`). The script recalculates all KPIs & charts inside Google Drive and updates the **Last Updated** timestamp immediately.
- **Written Comments (Q37–Q38, Q57–Q59):** Automatically excluded from the public snapshot and displayed only inside **Open Feedback (Admin Only)** after Admin login.
