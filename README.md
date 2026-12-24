# Student Academic Record Searching System

A full-stack academic record management and searching system with **role-based JWT authentication** (`admin`, `faculty`, `student`), persistent **Cloud SQL (PostgreSQL)** storage via Drizzle ORM, a synchronized **Binary Search Tree (BST)** index over normalized student IDs (e.g., `25IC041`, `25IC042`, `25IC043`), a **Data Science analytics layer**, CSV/Excel bulk import with hygiene reporting, and lineage-tagged PDF/Excel exports with optional PII masking.

## Architecture & Key Modules

```text
├── src/db/
│   ├── schema.ts               # Drizzle PostgreSQL schema (6 relational tables)
│   ├── index.ts                # PostgreSQL Pool (SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME)
│   └── seed.ts                 # Idempotent seeding + credential/sample sync
├── server/
│   ├── bst.ts                  # Real StudentBST (insert/dup reject/search/delete/in-order/telemetry)
│   ├── analytics.ts            # Hygiene audit, Cohort EDA, z-score/IQR outliers, baseline risk
│   ├── auth.ts                 # bcrypt verification, signed JWT Bearer tokens, RBAC middleware
│   ├── grades.ts               # 10-point grading & credit-weighted GPA calculator
│   ├── seedData.ts             # 5 depts, 25 courses, 27 students (incl. 25IC041–25IC043)
│   └── repositories/
│       └── students.ts         # Cloud SQL queries + synchronized BST index
├── tests/
│   └── analytics_bst.test.ts   # Node test suite for BST, telemetry, hygiene, EDA & risk math
├── src/
│   ├── components/
│   │   ├── DashboardView.tsx   # KPIs, Cohort EDA, BST telemetry/tracer, hygiene & risk table
│   │   ├── LoginPage.tsx       # Split-screen role-based email/password login
│   │   ├── SearchView.tsx      # Search, BST lookup trace, in-order sort, masked exports
│   │   ├── RecordModals.tsx    # Student CRUD, CSV/Excel import hygiene preview, marks/attendance
│   │   ├── StudentProfileView.tsx # Transcript, SGPA/CGPA, attendance & exports
│   │   └── ManagementViews.tsx # Gradebook, Departments/Courses, Users, API docs
│   ├── context/AuthContext.tsx # In-memory JWT session state (never stored in localStorage)
│   └── lib/export.ts           # Lineage metadata + optional PII masking for Excel/PDF
└── server.ts                   # Express API + Vite dev middleware
```

## Setup & Verification

1. Install dependencies: `npm install`
2. Required environment variables (see `.env.example`): `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, optional `JWT_SECRET`, `PORT` (default `3000`).
3. Start development server: `npm run dev`
4. Run automated unit tests (BST, telemetry, hygiene, EDA, outliers, risk math):
   ```bash
   npx tsx --test tests/analytics_bst.test.ts
   ```
5. Build for production: `npm run build`

## Sample Role Accounts

| Role | Email | Password | Access |
| --- | --- | --- | --- |
| Administrator | `admin@university.edu` | `Admin@123` | Full CRUD, bulk import, users, analytics, exports |
| Faculty / Staff | `faculty@university.edu` | `Faculty@123` | Search, marks, attendance, analytics, exports |
| Student | `aarav.mehta@university.edu` | `Student@123` | Own transcript & attendance only |

## BST & Telemetry Design

- **Normalization & Ordering**: `normalizeStudentId()` trims whitespace, strips spaces, and uppercases IDs (`" 25ic 041 "` → `"25IC041"`). Keys are ordered lexicographically in code-point order so `25IC041 < 25IC042 < 25IC043`.
- **Canonical Operations**: Insert rejects duplicate normalized IDs. Delete handles `leaf`, `one-child`, and `two-children` (using the **inorder successor**, minimum node of the right subtree). Default `roll_no` sorting runs directly via `tree.inOrder()`.
- **Telemetry Metrics**:
  - **Comparisons**: key comparisons performed along the search/insert/delete path.
  - **Hops**: edge transitions from root toward the target node.
  - **Height (node-based)**: empty = `0`, single node = `1`. Optimal height is `⌈log₂(n + 1)⌉`.
  - **Skew Ratio**: `height / idealHeight` (`1.00` = balanced; higher = skewed).
  - **Balance Factor**: `height(left) - height(right)`. Negative values indicate right-skew (e.g., inserting `25IC041 → 25IC042 → 25IC043` sequentially).
  - **Complexity**: Balanced BST lookup is `O(log n)`; skewed insertion chains degrade toward `O(n)`.

## Data Science Formulas

- **Descriptive Statistics** (computed over non-null values, always reporting `n`):
  - **Mean**: $\bar{x} = \frac{1}{n}\sum x_i$
  - **Median / Quartiles (`Q1`, `Q3`)**: Linear interpolation (type 7, matching NumPy/R default) at $p = 0.25, 0.50, 0.75$.
  - **IQR & Tukey Fences**: $\text{IQR} = Q_3 - Q_1$, lower fence $= Q_1 - 1.5 \times \text{IQR}$, upper fence $= Q_3 + 1.5 \times \text{IQR}$.
  - **Sample Std Dev**: $s = \sqrt{\frac{1}{n-1}\sum (x_i - \bar{x})^2}$ (population std dev also computed).
- **Outlier Detection**:
  - **Z-score rule**: $z = \frac{x - \bar{x}}{s}$, flagged when $|z| \ge 2.0$.
  - **IQR rule**: flagged when $x < Q_1 - 1.5\times\text{IQR}$ or $x > Q_3 + 1.5\times\text{IQR}$ (applied when $n \ge 4$).
- **Baseline Risk Score (0–100, transparent heuristic)**:
  - **CGPA Deficit (40%)**: `clamp((8.0 - cgpa) / 5.0, 0, 1) * 40`
  - **Attendance Shortfall (30%)**: `clamp((85 - avgAttendance) / 35, 0, 1) * 30`
  - **Active Backlogs (30%)**: `clamp(backlogCount / 3, 0, 1) * 30`
  - **Levels**: Low (`< 30`), Moderate (`30–59.99`), High (`≥ 60`).
  - *Disclaimer*: Intended strictly for educational demonstration and advising awareness—not a validated predictive model or automated decision system.

## Data Hygiene, Lineage & Privacy Masking

- **Ingest Validation**: Incoming student IDs are normalized before BST duplicate checks. Academic bounds enforce CGPA `[0, 10]`, internal `[0, 40]`, external `[0, 60]`, and `0 ≤ attended ≤ total`.
- **Export Lineage**: Excel exports include a dedicated **Lineage** sheet and PDF exports include header metadata recording data source, UTC timestamp, cohort size (`n`), active filter summary, and privacy mode.
- **Privacy Masking**: Both Search and Dashboard views include a **Mask PII** toggle (enabled by default) that redacts emails (`aa***@university.edu`), phone numbers (`***-***-0100`), and DOB (`****-**-**` on transcripts) in exported files.
- **Security**: Signed JWT Bearer tokens live strictly in React memory (no `localStorage`). Passwords are hashed with `bcryptjs`, and every API endpoint enforces role checks server-side.
