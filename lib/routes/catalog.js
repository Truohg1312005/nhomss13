// Phòng ban và chức vụ
import { query, one, rows, NOW } from "../db.js";
import { fail, notFound, ok, str, intOrNull } from "../util.js";

const ADMIN = ["ADMIN"];

async function checkManager(managerId) {
  const m = intOrNull(managerId);
  if (m === null) return null;
  if (Number.isNaN(m) || !(await one("SELECT 1 FROM employees WHERE id=$1", [m]))) throw fail("Trưởng phòng không tồn tại");
  return m;
}
function checkName(body) {
  const name = str(body.name);
  if (!name) throw fail("Vui lòng nhập tên");
  if (name.length > 100) throw fail("Tên tối đa 100 ký tự");
  return name;
}

export default [
  // ----- Phòng ban
  ["GET", "/api/departments", undefined, async () =>
    rows(
      `SELECT d.id, d.name, d.description, d."managerId", m."fullName" AS "managerName",
              (SELECT count(*) FROM employees e WHERE e."departmentId" = d.id) AS "employeeCount"
       FROM departments d LEFT JOIN employees m ON m.id = d."managerId" ORDER BY d.name`
    )],

  ["POST", "/api/departments", ADMIN, async ({ body }) => {
    const name = checkName(body);
    if (await one("SELECT 1 FROM departments WHERE name=$1", [name])) throw fail("Tên đã tồn tại");
    const mid = await checkManager(body.managerId);
    await query("INSERT INTO departments (name, description, \"managerId\") VALUES ($1,$2,$3)", [name, str(body.description) || null, mid]);
    return ok("Đã thêm phòng ban");
  }],

  ["PUT", "/api/departments/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM departments WHERE id=$1", [params.id]))) throw notFound("Phòng ban không còn tồn tại");
    const name = checkName(body);
    if (await one("SELECT 1 FROM departments WHERE name=$1 AND id<>$2", [name, params.id])) throw fail("Tên đã tồn tại");
    const mid = await checkManager(body.managerId);
    await query(
      `UPDATE departments SET name=$1, description=$2, "managerId"=$3, "updatedAt"=${NOW} WHERE id=$4`,
      [name, str(body.description) || null, mid, params.id]
    );
    return ok("Đã cập nhật");
  }],

  ["DELETE", "/api/departments/:id", ADMIN, async ({ params }) => {
    const d = await one("SELECT name FROM departments WHERE id=$1", [params.id]);
    if (!d) throw notFound("Phòng ban không còn tồn tại");
    const { n } = await one(`SELECT count(*) AS n FROM employees WHERE "departmentId"=$1`, [params.id]);
    if (n > 0) throw fail(`Không thể xóa: phòng ban "${d.name}" đang có ${n} nhân viên`);
    await query("DELETE FROM departments WHERE id=$1", [params.id]);
    return ok("Đã xóa");
  }],

  // ----- Chức vụ
  ["GET", "/api/positions", undefined, async () =>
    rows(
      `SELECT p.id, p.name, (SELECT count(*) FROM employees e WHERE e."positionId" = p.id) AS "employeeCount"
       FROM positions p ORDER BY p.name`
    )],

  ["POST", "/api/positions", ADMIN, async ({ body }) => {
    const name = checkName(body);
    if (await one("SELECT 1 FROM positions WHERE name=$1", [name])) throw fail("Tên đã tồn tại");
    await query("INSERT INTO positions (name) VALUES ($1)", [name]);
    return ok("Đã thêm chức vụ");
  }],

  ["PUT", "/api/positions/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM positions WHERE id=$1", [params.id]))) throw notFound("Chức vụ không còn tồn tại");
    const name = checkName(body);
    if (await one("SELECT 1 FROM positions WHERE name=$1 AND id<>$2", [name, params.id])) throw fail("Tên đã tồn tại");
    await query(`UPDATE positions SET name=$1, "updatedAt"=${NOW} WHERE id=$2`, [name, params.id]);
    return ok("Đã cập nhật");
  }],

  ["DELETE", "/api/positions/:id", ADMIN, async ({ params }) => {
    const p = await one("SELECT name FROM positions WHERE id=$1", [params.id]);
    if (!p) throw notFound("Chức vụ không còn tồn tại");
    const { n } = await one(`SELECT count(*) AS n FROM employees WHERE "positionId"=$1`, [params.id]);
    if (n > 0) throw fail(`Không thể xóa: chức vụ "${p.name}" đang có ${n} nhân viên`);
    await query("DELETE FROM positions WHERE id=$1", [params.id]);
    return ok("Đã xóa");
  }],
];
