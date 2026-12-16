export default `-- HRLMS: 14 bảng theo file 09 Database Design (PostgreSQL)
CREATE TABLE IF NOT EXISTS departments (
  id serial PRIMARY KEY,
  name varchar(100) NOT NULL UNIQUE,
  description varchar(255),
  "managerId" int,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS positions (
  id serial PRIMARY KEY,
  name varchar(100) NOT NULL UNIQUE,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS employees (
  id serial PRIMARY KEY,
  code varchar(20) NOT NULL UNIQUE,
  "fullName" varchar(100) NOT NULL,
  "birthDate" date,
  gender varchar(10),
  email varchar(100) NOT NULL UNIQUE,
  phone varchar(10),
  "departmentId" int NOT NULL REFERENCES departments(id),
  "positionId" int NOT NULL REFERENCES positions(id),
  "managerId" int REFERENCES employees(id),
  "startDate" date NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'OFFICIAL',
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
DO $$ BEGIN
  ALTER TABLE departments ADD CONSTRAINT fk_departments_manager FOREIGN KEY ("managerId") REFERENCES employees(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS accounts (
  id serial PRIMARY KEY,
  "employeeId" int NOT NULL UNIQUE REFERENCES employees(id),
  username varchar(50) NOT NULL UNIQUE,
  "passwordHash" varchar(255) NOT NULL,
  role varchar(20) NOT NULL DEFAULT 'EMPLOYEE',
  status varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "mustChangePassword" boolean NOT NULL DEFAULT false,
  "failedCount" int NOT NULL DEFAULT 0,
  "lockedUntil" timestamp,
  "lastLoginAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS leave_types (
  id serial PRIMARY KEY,
  name varchar(100) NOT NULL UNIQUE,
  "daysPerYear" numeric(4,1) NOT NULL,
  "isPaid" boolean NOT NULL,
  "hasOwnBalance" boolean NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS leave_balances (
  id serial PRIMARY KEY,
  "employeeId" int NOT NULL REFERENCES employees(id),
  "leaveTypeId" int NOT NULL REFERENCES leave_types(id),
  year int NOT NULL,
  total numeric(4,1) NOT NULL DEFAULT 0,
  used numeric(4,1) NOT NULL DEFAULT 0,
  held numeric(4,1) NOT NULL DEFAULT 0,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp,
  UNIQUE ("employeeId", "leaveTypeId", year),
  CONSTRAINT ck_leave_balance_amounts CHECK (total >= 0 AND used >= 0 AND held >= 0 AND total >= used + held)
);
CREATE TABLE IF NOT EXISTS balance_adjustments (
  id serial PRIMARY KEY,
  "balanceId" int NOT NULL REFERENCES leave_balances(id),
  "oldTotal" numeric(4,1) NOT NULL,
  "newTotal" numeric(4,1) NOT NULL,
  reason varchar(500) NOT NULL,
  "adjustedBy" int NOT NULL REFERENCES accounts(id),
  "adjustedAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS holidays (
  id serial PRIMARY KEY,
  "holidayDate" date NOT NULL UNIQUE,
  name varchar(100) NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS work_weeks (
  id serial PRIMARY KEY,
  "dayOfWeek" smallint NOT NULL UNIQUE,
  "isWorking" boolean NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS attendances (
  id serial PRIMARY KEY,
  "employeeId" int NOT NULL REFERENCES employees(id),
  "workDate" date NOT NULL,
  "checkIn" time,
  "checkOut" time,
  hours numeric(4,1) NOT NULL DEFAULT 0,
  note varchar(255),
  "editReason" varchar(255),
  "editedBy" int REFERENCES accounts(id),
  "editedAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp,
  UNIQUE ("employeeId", "workDate")
);
CREATE TABLE IF NOT EXISTS leave_requests (
  id serial PRIMARY KEY,
  code varchar(10) NOT NULL UNIQUE,
  "employeeId" int NOT NULL REFERENCES employees(id),
  "leaveTypeId" int NOT NULL REFERENCES leave_types(id),
  "fromDate" date NOT NULL,
  "toDate" date NOT NULL,
  session varchar(10) NOT NULL DEFAULT 'FULL',
  days numeric(4,1) NOT NULL,
  reason varchar(500) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING_L1',
  "currentLevel" smallint NOT NULL DEFAULT 1,
  "totalLevels" smallint NOT NULL DEFAULT 1,
  "approver1Role" varchar(20) NOT NULL DEFAULT 'DIRECT_MANAGER',
  "approver2Role" varchar(20),
  "approver1Id" int REFERENCES employees(id),
  "approver2Id" int REFERENCES employees(id),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp,
  CONSTRAINT ck_leave_request_dates CHECK ("toDate" >= "fromDate"),
  CONSTRAINT ck_leave_request_days CHECK (days > 0)
);
CREATE INDEX IF NOT EXISTS ix_lr_emp_status ON leave_requests ("employeeId", status);
CREATE INDEX IF NOT EXISTS ix_lr_dates ON leave_requests ("fromDate", "toDate");
CREATE TABLE IF NOT EXISTS approval_rules (
  id serial PRIMARY KEY,
  "fromDays" numeric(4,1) NOT NULL,
  "toDays" numeric(4,1) NOT NULL,
  levels smallint NOT NULL DEFAULT 1,
  approver1 varchar(20) NOT NULL DEFAULT 'DIRECT_MANAGER',
  approver2 varchar(20),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp,
  CONSTRAINT ck_approval_rule_days CHECK ("fromDays" <= "toDays")
);
CREATE TABLE IF NOT EXISTS approval_histories (
  id serial PRIMARY KEY,
  "requestId" int NOT NULL REFERENCES leave_requests(id),
  "actorId" int NOT NULL REFERENCES employees(id),
  action varchar(20) NOT NULL,
  level smallint,
  note varchar(500),
  "actedAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  "recipientId" int NOT NULL REFERENCES employees(id),
  content varchar(600) NOT NULL,
  "requestId" int REFERENCES leave_requests(id),
  "isRead" boolean NOT NULL DEFAULT false,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp
);
CREATE INDEX IF NOT EXISTS ix_notif_recipient ON notifications ("recipientId", "isRead");
CREATE TABLE IF NOT EXISTS audit_logs (
  id serial PRIMARY KEY,
  "actorId" int,
  "actorName" varchar(100),
  "actorRole" varchar(20),
  action varchar(60) NOT NULL,
  entity varchar(40),
  "entityId" int,
  detail varchar(500),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
);
CREATE INDEX IF NOT EXISTS ix_audit_created ON audit_logs ("createdAt" DESC);

-- ===== Đợt 15: quên mật khẩu, xác thực 2 lớp, giới hạn tần suất, làm thêm giờ =====
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS "totpSecret" varchar(300);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS "totpEnabled" boolean NOT NULL DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS "backupCodes" text;
CREATE TABLE IF NOT EXISTS password_resets (
  id serial PRIMARY KEY,
  "accountId" int NOT NULL REFERENCES accounts(id),
  "tokenHash" varchar(64) NOT NULL UNIQUE,
  "expiresAt" timestamp NOT NULL,
  "usedAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key varchar(150) PRIMARY KEY,
  count int NOT NULL,
  "resetAt" timestamp NOT NULL
);
CREATE TABLE IF NOT EXISTS overtime_requests (
  id serial PRIMARY KEY,
  code varchar(20) NOT NULL UNIQUE,
  "employeeId" int NOT NULL REFERENCES employees(id),
  "workDate" date NOT NULL,
  hours numeric(3,1) NOT NULL,
  reason varchar(500) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING',
  "approverId" int REFERENCES employees(id),
  "approverRole" varchar(20),
  credit numeric(3,1) NOT NULL DEFAULT 0,
  "decidedBy" int REFERENCES employees(id),
  "decidedAt" timestamp,
  note varchar(500),
  "createdAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  "updatedAt" timestamp,
  CONSTRAINT ck_ot_hours CHECK (hours >= 0.5 AND hours <= 12)
);
CREATE INDEX IF NOT EXISTS ix_ot_employee ON overtime_requests ("employeeId", "workDate");

-- Đợt 16: chấm công tự động, chốt công
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS source varchar(10) NOT NULL DEFAULT 'MANUAL';
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS "checkInIp" varchar(60);
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS "checkOutIp" varchar(60);
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS "reviewedBy" int;
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS "reviewedAt" timestamp;
CREATE TABLE IF NOT EXISTS attendance_locks (
  month char(7) PRIMARY KEY,
  "lockedBy" int,
  "lockedAt" timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
);
`;
