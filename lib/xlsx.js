import ExcelJS from "exceljs";

// Tạo tệp Excel một sheet: headers là mảng tiêu đề, data là mảng các dòng
export async function sheetFile(sheetName, headers, data, fileName) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  data.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.columns.forEach((c, i) => {
    const len = Math.max(String(headers[i] ?? "").length, ...data.map((r) => String(r[i] ?? "").length));
    c.width = Math.min(40, Math.max(10, len + 3));
  });
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    __raw: {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
      body: buf,
    },
  };
}
