// Dữ liệu khởi tạo (file 09, mục 6) và bộ dữ liệu test (file 10, sheet "Dữ liệu test")
import bcrypt from "bcryptjs";
import { tx } from "./db.js";

export const TEST_PASSWORD = "Test@1234";
export const TEMP_PASSWORD = "Tam@12345";

export async function seed() {
  const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(new Date()));
  const hashTest = bcrypt.hashSync(TEST_PASSWORD, 8);
  const hashTemp = bcrypt.hashSync(TEMP_PASSWORD, 8);

  await tx(async (c) => {
    const ins = async (sql, p) => (await c.query(sql + " RETURNING id", p)).rows[0].id;

    const dept = {};
    for (const n of ["Hành chính nhân sự", "Kỹ thuật", "Kinh doanh", "Hỗ trợ"])
      dept[n] = await ins("INSERT INTO departments (name) VALUES ($1)", [n]);
    const pos = {};
    for (const n of ["Trưởng phòng", "Chuyên viên", "Nhân viên hỗ trợ"])
      pos[n] = await ins("INSERT INTO positions (name) VALUES ($1)", [n]);

    const emp = {};
    const list = [
      ["NV001", "Nguyễn Văn An", "an.nguyen@hrlms.test", "Hành chính nhân sự", "Chuyên viên"],
      ["NV002", "Trần Thị Bình", "binh.tran@hrlms.test", "Hành chính nhân sự", "Chuyên viên"],
      ["NV003", "Lê Văn Cường", "cuong.le@hrlms.test", "Kỹ thuật", "Trưởng phòng"],
      ["NV004", "Phạm Thị Dung", "dung.pham@hrlms.test", "Kinh doanh", "Trưởng phòng"],
      ["NV005", "Hoàng Văn Em", "em.hoang@hrlms.test", "Kỹ thuật", "Chuyên viên"],
      ["NV006", "Vũ Thị Phương", "phuong.vu@hrlms.test", "Kỹ thuật", "Chuyên viên"],
      ["NV007", "Đặng Văn Giang", "giang.dang@hrlms.test", "Kinh doanh", "Chuyên viên"],
      ["NV008", "Bùi Thị Hà", "ha.bui@hrlms.test", "Hỗ trợ", "Nhân viên hỗ trợ"],
      ["NV009", "Phan Văn Khoa", "khoa.phan@hrlms.test", "Hành chính nhân sự", "Chuyên viên"],
    ];
    for (const [code, name, email, d, p] of list) {
      const phone = "0900000" + code.substring(2);
      emp[code] = await ins(
        `INSERT INTO employees (code, "fullName", email, "departmentId", "positionId", gender, phone, "startDate", status)
         VALUES ($1,$2,$3,$4,$5,'Khác',$6,'2024-01-15','OFFICIAL')`,
        [code, name, email, dept[d], pos[p], phone]
      );
    }
    // Quản lý trực tiếp và người phụ trách phòng ban
    await c.query(`UPDATE employees SET "managerId"=$1 WHERE code IN ('NV005','NV006')`, [emp.NV003]);
    await c.query(`UPDATE employees SET "managerId"=$1 WHERE code = 'NV007'`, [emp.NV004]);
    await c.query(`UPDATE departments SET "managerId"=$1 WHERE name='Kỹ thuật'`, [emp.NV003]);
    await c.query(`UPDATE departments SET "managerId"=$1 WHERE name='Kinh doanh'`, [emp.NV004]);

    // Tài khoản (NV009 chưa có tài khoản; admin01 dùng mật khẩu tạm)
    const accs = [
      ["NV001", "admin01", "ADMIN", hashTemp, true],
      ["NV002", "admin02", "ADMIN", hashTest, false],
      ["NV003", "ql.cuong", "MANAGER", hashTest, false],
      ["NV004", "ql.dung", "MANAGER", hashTest, false],
      ["NV005", "nv.em", "EMPLOYEE", hashTest, false],
      ["NV006", "nv.phuong", "EMPLOYEE", hashTest, false],
      ["NV007", "nv.giang", "EMPLOYEE", hashTest, false],
      ["NV008", "nv.ha", "EMPLOYEE", hashTest, false],
    ];
    for (const [code, user, role, hash, must] of accs)
      await c.query(
        `INSERT INTO accounts ("employeeId", username, "passwordHash", role, "mustChangePassword") VALUES ($1,$2,$3,$4,$5)`,
        [emp[code], user, hash, role, must]
      );

    // Loại nghỉ
    const types = [
      ["Phép năm", 12, true, true],
      ["Nghỉ ốm", 6, true, true],
      ["Không lương", 0, false, false],
    ];
    const typeId = {};
    for (const [n, d, paid, own] of types)
      typeId[n] = await ins(
        `INSERT INTO leave_types (name, "daysPerYear", "isPaid", "hasOwnBalance") VALUES ($1,$2,$3,$4)`,
        [n, d, paid, own]
      );

    // Số phép năm 2026
    for (const code of Object.keys(emp)) {
      const used = code === "NV006" ? 9 : code === "NV007" ? 12 : 0;
      await c.query(
        `INSERT INTO leave_balances ("employeeId","leaveTypeId",year,total,used) VALUES ($1,$2,$3,12,$4)`,
        [emp[code], typeId["Phép năm"], year, used]
      );
      await c.query(
        `INSERT INTO leave_balances ("employeeId","leaveTypeId",year,total,used) VALUES ($1,$2,$3,6,0)`,
        [emp[code], typeId["Nghỉ ốm"], year]
      );
    }

    // Lịch làm việc: thứ 2 - thứ 6
    for (let d = 1; d <= 7; d++)
      await c.query(`INSERT INTO work_weeks ("dayOfWeek","isWorking") VALUES ($1,$2)`, [d, d <= 5]);

    // Ngày lễ
    await c.query(`INSERT INTO holidays ("holidayDate", name) VALUES ('2026-09-02','Quốc khánh'), ('2027-01-01','Tết Dương lịch')`);

    // Quy tắc phê duyệt mặc định
    await c.query(
      `INSERT INTO approval_rules ("fromDays","toDays",levels,approver1,approver2) VALUES (1,2,1,'DIRECT_MANAGER',NULL), (3,365,2,'DIRECT_MANAGER','ADMIN')`
    );
  });
}
