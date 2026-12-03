# Add "Import Excel" to Loading Plan — update guide

**Supabase: nothing to change.** No SQL, no seed file, no function redeploy. Your data stays exactly as it is.
**GitHub: 4 files only** (2 new, 2 replaced). The site rebuilds itself in about 2 minutes.

| File (path in your repo) | What to do |
|---|---|
| `src/lib/importLoading.js` | **NEW** – reads the Excel, compares, writes only what changed |
| `src/components/LoadingImportModal.jsx` | **NEW** – the Import screen |
| `src/pages/admin/AdminLoading.jsx` | **REPLACE** – adds the "Import Excel" button (4 small lines) |
| `src/lib/perms.js` | **REPLACE** – adds the permission tick "Import loading plan from Excel" (1 line) |

---

## STEP 0 — Safety backup (2 minutes, recommended)
On your live site open **Loading Summary → "Full – all customers Excel"** and **FGS Stock → Excel**. Keep the two files. (The import never deletes, but a backup costs nothing.)

## STEP 1 — Put the 4 files on GitHub (choose ONE way)

### Way A – upload the folder (easiest)
1. Unzip `loading-import-update.zip`. You get a folder `loading-import-update` containing a folder `src`.
2. GitHub → your repo `fgs-live` → **Add file → Upload files**.
3. Drag the **`src` folder** (the one *inside* `loading-import-update`) into the browser. GitHub keeps the paths, so the 2 existing files are replaced and the 2 new ones are added.
4. Scroll down → message `Add loading plan import` → **Commit changes** (to `main`).

### Way B – edit in the GitHub web editor
1. **New files** – repo → open folder `src/lib` → **Add file → Create new file** → name `importLoading.js` → paste the full content of `importLoading.js` (provided) → **Commit**.
   Then folder `src/components` → **Create new file** → `LoadingImportModal.jsx` → paste → **Commit**.
2. **perms.js** – open `src/lib/perms.js` → pencil icon ✏ → find the line starting with `{ key: 'loading.delete',` and add this line **just above it**:
   ```js
     { key: 'loading.import',     group: 'Loading',    label: 'Import loading plan from Excel',       desc: 'Bulk upload loading sheets - only adds / updates, never deletes' },
   ```
   → **Commit**.
3. **AdminLoading.jsx** – open `src/pages/admin/AdminLoading.jsx` → ✏ → make these 4 edits → **Commit**:
   - **(a)** Under the line `import { ContainerModal, useCustomerNames } from '../../components/ContainerModals.jsx'` add:
     ```js
     import LoadingImportModal from '../../components/LoadingImportModal.jsx'
     ```
   - **(b)** Find `const [addLine, setAddLine] = useState(false), [newCont, setNewCont] = useState(false), [editCont, setEditCont] = useState(null)` and add `, [imp, setImp] = useState(false)` at the end of that line.
   - **(c)** Find the button `<button className="btn" onClick={apply90} ...>Apply 90% plan</button>` and add this line **just above it**:
     ```jsx
     {can('loading.import') && <button className="btn" onClick={() => setImp(true)}><Icon name="upload" size={16} />Import Excel</button>}
     ```
   - **(d)** Find the line `<AddLine open={addLine} onClose={() => setAddLine(false)} customer={name} />` and add this line **just above it**:
     ```jsx
     <LoadingImportModal open={imp} onClose={() => setImp(false)} customer={name} />
     ```

## STEP 2 — Wait for the build
Repo → **Actions** tab → the newest run turns green (≈ 2 min). Then on your site press **Ctrl + F5** (hard refresh).
If it turns red, open the run and look at the error: it is almost always a missing line from Way B — re-check edits (a)–(d).

## STEP 3 — Who can see the button
* **Administrators:** automatically.
* **Other users:** Admin → **Users & Roles** → *Edit* the user → tick **"Import loading plan from Excel"** (and they also need *Edit loading plan & allocations*; to create new containers they need *Create / edit containers*).
* *Optional:* make new Manager / Loading Officer users get it by default — Supabase → SQL Editor → run (changes only the role templates, no data):
  ```sql
  update public.roles
     set permissions = array_append(permissions, 'loading.import')
   where name in ('manager','loading_officer') and not ('loading.import' = any(permissions));
  ```

## STEP 4 — How to use it
1. **Admin → Loading Plan → Import Excel.**
2. Choose your `.xlsx`. It understands **your old Sportano / PCM sheets** and **Excel files downloaded from this site**. (**Download blank template** gives you an empty file in the right layout.)
3. The **customer is detected** from the file (Cust column → sheet name → file name). If it cannot tell, you must choose it. It never silently uses the tab you were on.
4. Read the **preview**: *New lines · Changed lines · Already same · New containers · Qty added/changed/removed*, the containers found, and the first lines that will change.
   A red **"Wrong customer?"** box appears if none of the file's lines match that customer's existing lines.
5. Press **Import now**. It appears on the public site instantly.

### What the import does — and never does
| | |
|---|---|
| ✅ New order line (PC No + Seq not found) | **added** |
| ✅ Existing line with different Order / Plan / FGS / Prod. bal / Carton / Color / Size / Model | **updated** (only the fields that differ) |
| ✅ Quantity in a container cell | **added or changed** (only when the cell has a number) |
| ✅ New container column (e.g. `1x40HC`, Done / Loaded in row 1) | **created** with the status from the file |
| 🔒 Existing containers | **status and dates are kept** (turn on the option to update status from the file) |
| 🔒 Lines / containers / quantities that are **not in the file** | **left untouched – nothing is ever deleted** |
| 🔒 Empty container cells | leave the system quantity alone (turn on "Empty cells remove existing quantities" only if the file is the full truth) |
| 🔒 Containers already **Loaded** | not changed unless you have the *finalize* function |
| 🔒 Formula cells with no saved result (file saved by a tool that does not calculate) | **skipped**, never read as 0 |

Importing the **same file twice changes nothing** the second time, so it is safe to retry if your internet drops half-way.
Every change is written to **Admin → Activity Log**.

### Columns it recognises (names are flexible)
`Cust` · `PC No` / `SC` · `Seq` · `Model No` / `Style Description` · `Color` · `Size` · `Carton Measurement` (like `970*195*510`) ·
`Order Qty` / `TTL QTY` · `Plan Qty` / `90% Qty` · `Qty In FGS` · `Production Bal` · and one **`Qty`** column per container
(row 1 = Done / Loaded, row 2 = `1x40HC`, row 3 = container number). PC No typed once per block is carried down automatically.

---

## What I tested (before giving you this)
* Your **real Sportano and PCM files re-imported into your existing data → "nothing to change"** (34 and 40 lines identical).
* **First import** of the PCM file into an empty system → 40 lines, 14 containers (the 20GP kept), 6,777 pcs, 10th container Loaded.
* **Edited file** (one quantity, one order qty, one brand-new line) → exactly 1 new + 1 changed line + 1 quantity change; nothing deleted, no container created.
* Excel exported from this site can be imported back; wrong-customer warning; customer detection.
* Both site builds (with and without Supabase keys) compile; all earlier export tests still pass.

Not tested against a live Supabase project (I have no access to yours). The import uses the same save calls as the existing FGS Stock import and normal edits, and your permission rules apply as usual.
