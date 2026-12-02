# FGS Live — Stock & Loading website

A fast, modern, **live** website for your FGS Stock, customer-wise Loading Summary and container tracking.
The public pages are **view-only**; everything is edited from a **role-based Admin Dashboard**, and every change
appears on the public pages **instantly** (no refresh).

```
 Visitors / viewers ──►  GitHub Pages (the website)  ◄──►  Supabase (database + login + live sync)
                         free static hosting               free PostgreSQL, Auth, Realtime
```

| Public site (view only)                                   | Admin dashboard (needs login + permission)                       |
|-----------------------------------------------------------|------------------------------------------------------------------|
| **FGS Stock** – your old *Register View* (customer blocks, yellow subtotals, red total) | Edit FGS Stock, import Excel, internal *Incomplete & Extra bikes* |
| **Loading Summary** – customer-wise, containers as columns | Loading Plan matrix – edit order lines + qty per container       |
| **Containers** – Loaded / Pending, select, download      | Container status, **Expected / Actual / Final** loading dates    |
| **Calculator** – CBM, carton packing, 90 % plan          | **Users & Roles** – pick the exact functions per user            |
| Download **Excel + PDF** (combined or separate ZIP)       | Settings, Activity Log, loading **alerts (1 day before)**        |

---

## PART 0 — What you need (all free)

1. A **GitHub** account – https://github.com
2. A **Supabase** account – https://supabase.com  (sign in with GitHub)
3. This folder on your computer (unzipped).  Optional: **Node.js 20+** if you want to run it on your PC.

> **Try it first, no setup:** run `npm install` then `npm run dev` and press **“Open demo mode”**. It shows the whole site with your real
> FGS / Sportano / PCM data stored only in your browser. (Or skip to Part 2.)

---

## PART 1 — Create the Supabase database (≈ 10 minutes)

### 1.1 Create the project
1. Go to https://supabase.com → **Sign in** → **New project**.
2. **Name:** `fgs-live`  ·  **Database password:** make a strong one and **save it** somewhere safe.
3. **Region:** choose the closest to you (e.g. *Southeast Asia – Singapore*).  → **Create new project**. Wait ~2 minutes.

### 1.2 Create the tables, security and rules
1. Left menu → **SQL Editor** → **New query**.
2. Open `supabase/01_schema.sql` from this folder, copy **everything**, paste, press **Run**.
   You should see **Success**. (This creates the tables, permission rules, live-sync and the “first user becomes Admin” rule.)
3. **New query** again → open `supabase/02_seed_data.sql`, copy everything, paste, **Run**.
   This loads your real data: **204 stock lines, 12 incomplete bikes, 74 loading lines, 25 containers**.
   > ⚠ Run `02_seed_data.sql` **only once**. Running it again erases all stock/loading/container data and restores the starter data.

### 1.3 Copy your two keys
Left menu → **Project Settings** (gear) → **API** (or **API Keys**). Copy:
* **Project URL** → looks like `https://abcdefghijkl.supabase.co`
* **anon public** key (newer projects call it **Publishable key**, `sb_publishable_…`) – a long text.

> These two are **safe to put in the website** – they are public by design; your data is protected by the permission rules from step 1.2.
> **Never** copy the *service_role / secret* key into GitHub or the website.

### 1.4 Create YOUR admin login
1. Left menu → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter your **email** and a **password**, tick **Auto Confirm User**, **Create user**.
3. Because you are the **first** user ever created, you automatically become **Administrator**.

### 1.5 Lock the front door (recommended)
**Authentication** → **Sign In / Providers** (older UI: *Providers → Email* or *Settings*) → switch **OFF “Allow new users to sign up”**.
Now only the admin can create users (from the dashboard).

### 1.6 Deploy the “admin-users” function (lets the dashboard create logins)
Creating logins needs a secret key, so it runs on Supabase’s server – not in the browser.

**Option A – in the browser (easiest)**
1. Left menu → **Edge Functions** → **Deploy a new function** (or **Create a new function**) → **Via Editor**.
2. Name it exactly **`admin-users`**.
3. Delete the sample code, paste the whole content of `supabase/functions/admin-users/index.ts`, press **Deploy**.

**Option B – command line**
```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF      # the part before .supabase.co
supabase functions deploy admin-users
```
*(Keep “Verify JWT” **on** – the function checks the caller itself.)*

### 1.7 Check live sync is on
**Database** → **Publications** → `supabase_realtime`: the tables `fgs_stock`, `loading_orders`, `containers`, `container_items` … should be listed
(the SQL already did this). If you ever see them missing, re-run `01_schema.sql`.

---

## PART 2 — Put the website on GitHub (≈ 10 minutes)

### 2.1 Create the repository
1. https://github.com → **+** (top right) → **New repository**.
2. Name: `fgs-live`. Choose **Public** *(free GitHub accounts can publish Pages only from public repos; the code contains no secrets, and your data is protected by Supabase)*.
   Do **not** tick “Add a README”. → **Create repository**.

### 2.2 Upload the files — pick ONE way

**Way 1 – Git commands (recommended)**
```bash
cd fgs-live                       # this folder
git init
git add .
git commit -m "FGS Live"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-NAME/fgs-live.git
git push -u origin main
```
**Way 2 – GitHub Desktop:** *File → Add local repository → choose this folder → Publish repository*.

**Way 3 – Web upload:** on the empty repo page click **uploading an existing file**, drag **everything except** the hidden folder `.github`, **Commit**.
Then **Add file → Create new file**, type the name `.github/workflows/deploy.yml` (typing the slashes creates the folders),
paste the content of that file from this folder, **Commit**.

### 2.3 Add your two keys as Secrets
Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Add **two**:

| Name | Value |
|------|-------|
| `VITE_SUPABASE_URL` | your Project URL from step 1.3 |
| `VITE_SUPABASE_ANON_KEY` | your anon / publishable key from step 1.3 |

### 2.4 Turn on GitHub Pages
Repo → **Settings** → **Pages** → **Build and deployment** → **Source: GitHub Actions**.

### 2.5 Build & open the site
1. Repo → **Actions** tab → the workflow **“Deploy site to GitHub Pages”** runs by itself (~2 min). If it ran before you did 2.3/2.4, press **Re-run all jobs**.
2. When it is green, open **`https://YOUR-GITHUB-NAME.github.io/fgs-live/`** — that is your live website. 🎉
3. Every time you upload a change to `main`, the site rebuilds automatically.

---

## PART 3 — First steps in the Admin Dashboard

1. On the site click **Sign in** → use the email/password from step 1.4 → you land in **Admin**.
2. **Users & Roles → New user**: type name, email, press **Generate** for a password, choose a **Role template**
   (it ticks the usual functions), then **tick / untick any function** you want, **Create user**. Send them the email + password.
3. **Containers**: set **Expected date** and **Actual date** for each container; press **Plan done** when the plan is finished.
4. **Settings**: add customers / sizes / periods, adjust container types (capacity in CBM), switch **Public access** on/off.

### The functions (permissions) you can tick per user
| Function | Lets the user… |
|---|---|
| Open Admin Dashboard | sign in to the admin area |
| Add / edit FGS Stock lines · Import from Excel · Delete | edit the stock register |
| Incomplete & Extra bikes (internal) | see/edit the internal sheet (never public) |
| Edit loading plan & allocations · Delete lines | order lines, plan qty, qty per container |
| Create / edit containers | type, Planned ⇄ Plan Done, expected & actual dates |
| **Set FINAL loading date (mark Loaded)** | confirm loading / revert a loaded container |
| Delete containers | remove a container |
| See loading preparation alerts | bell + banners (1 day before loading) |
| Settings & lists · Manage users · Manage role templates · View activity log | system areas |

Role templates: *Administrator (everything), Manager, Stock Officer, Loading Officer, Shipping, Viewer*. Only an Administrator can create
another Administrator or hand out “Manage users / roles”. The database itself enforces every rule — hiding a button is not the only protection.

---

## PART 4 — Container workflow & notifications

```
 Planned ──► Plan Done ──► (Actual loading date set) ──► ⏰ alert 1 day before ──► Set FINAL date ──► LOADED
```
* **Expected loading date** – your first estimate.  **Actual loading date** – the day loading will really happen.
* **1 day before the Actual date** an alert appears (bell icon with a red number, banner on the Admin overview, “Prepare tomorrow” tag on the container,
  and a browser pop-up if you press *Enable browser alerts* in the bell). It also shows **“Loading today”** and **“Overdue”**.
* **Set final date** (needs the *finalize* function) → status becomes **Loaded** for everybody instantly, the container moves to the *Loaded* tab,
  and its quantities are locked for people without the finalize function. **Revert** puts it back to *Plan Done*.

> ℹ Alerts are calculated live from the container dates, so they appear whenever a person with the alert function has the site open.
> Email / Telegram / WhatsApp reminders while nobody is online need an extra scheduled job — easy to add later (ask for it).

---

## PART 5 — Downloads (public site, no login needed)

| Where | What you can download |
|---|---|
| **FGS Stock** | the current view (period / customer / search) as **Excel** or **PDF** |
| **Loading Summary** | one customer, or **Full – all customers**, as Excel or PDF |
| **Containers** | tick containers (or *Select all shown* on the Loaded / Pending tab) → **combined** Excel/PDF (one file) or **separate** Excel/PDF (ZIP, one file per container) |

Excel files contain real formulas (totals, balance, CBM) so you can keep working in Excel.

---

## PART 6 — The Calculator

* **Container**: choose 40HC / 40GP / 20GP (or type your own CBM and inner size).
* **Bikes**: add lines from the loading plan (quantity pre-filled with the balance) or type model + carton L×W×H + qty.
* Shows **CBM per bike, line CBM, total CBM, utilisation %, CBM left**, and the **carton-packing check** from your scratch sheet
  (bikes per row = ⌊width ÷ carton width⌋ × ⌊height ÷ carton height⌋, length used vs container length). You may type your own *Bikes/row* to override.
* **Quantity planner** = the “90 %” columns of the PCM sheet: plan qty (rounded down to 10), balance, balance CBM, containers needed.
* Admins can press **Save as planned container** to turn the calculation into a real container.

---

## PART 7 — Run it on your own computer (optional)

```bash
npm install
cp .env.example .env        # then put your two Supabase values inside (or leave empty for demo mode)
npm run dev                 # http://localhost:5173
npm test                    # builds every Excel/PDF export with your data and checks the numbers
npm run build               # production build into /dist
```

---

## PART 8 — Security notes
* The anon key is public by design. **Row Level Security** in the database decides who can read/write — tested for: visitors can read but not write,
  viewers cannot write, officers cannot finalize without the function, internal sheet hidden from the public.
* To hide **all** data from the public: *Admin → Settings → Public access → off*. Then everyone must sign in (create “Viewer” users).
* The secret *service_role* key exists only inside Supabase’s function runtime. Never paste it anywhere.
* Every change is written to the **Activity Log** (who, what, when).

## PART 9 — Good to know / troubleshooting
| Problem | Fix |
|---|---|
| Site shows “FGS Live is almost ready” | The two Secrets (2.3) are missing/misspelled → fix → re-run the Action |
| Blank page or 404 on GitHub | Settings → Pages → Source must be **GitHub Actions** |
| “permission denied / row-level security” when saving | That user lacks the function → tick it in Users & Roles |
| “Failed to send a request to the Edge Function” on Users | Step 1.6 not done / function not named `admin-users` |
| Cannot sign in | Check email/password; was the user **Auto Confirmed**? Is the user **Active**? |
| Site slow to wake after weeks of no use | **Free Supabase projects pause after ~7 days without activity** → press *Restore* in the dashboard (data is kept) |
| Want a backup | Use the Excel download buttons, or Supabase → Database → Backups / `pg_dump` |

### Assumptions made while converting your Excel files (please review)
* Container **capacity** defaults: 40HC = 65 CBM, 40GP = 58, 20GP = 28 (your sheets load ~56–64 CBM per 40HC). Change in *Settings → Container types*.
* The word **“Done”** above containers in your sheets became **Plan Done**; PCM’s **10th container** (“Loaded”) is imported as **Loaded** but has **no final date** – set it.
* Containers are named `SPT-01…SPT-11` (Sportano) and `PCM-01…PCM-14` (PCM; the 14th is the 20GP). Rename freely.
* Two PCM lines look like typing slips in the source file: **26074 #4 Ridge-HT-26AR** (order 2, plan 180) and **26124 #4 Compact-20** (order 150, plan 180).
* “FGS store” in the loading plan is looked up automatically from FGS Stock by customer + SC + seq (found for 22 of 74 lines).
* Notifications are live in-app alerts (see Part 4); the site never changes FGS Stock automatically when a container is loaded.

## Folder map
```
supabase/01_schema.sql           tables, permissions (RLS), triggers, live-sync     ← run first
supabase/02_seed_data.sql        your Excel data                                     ← run once
supabase/functions/admin-users   Edge Function that creates/edits user logins
src/lib/*                        data store + realtime, calculations, Excel/PDF builders
src/pages/*                      public pages          src/pages/admin/*   admin dashboard
.github/workflows/deploy.yml     builds & publishes to GitHub Pages on every push
scripts/selftest.mjs             `npm test` — export/calculation checks
```
