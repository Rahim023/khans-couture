import PDFDocument from "pdfkit";
import { readFileSync } from "node:fs";
const logo = readFileSync(
  new URL("../assets/kc-monogram.png", import.meta.url),
);
const money = (n) =>
  "INR " +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function invoicePdf(d) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    info: { Title: d.number, Author: d.shop?.name || "Khan’s Couture" },
  });
  const wine = "#551927",
    ink = "#39251f",
    gold = "#865326",
    rule = "#dfd1bd",
    cream = "#faf6ed";
  const normal = "Helvetica",
    bold = "Helvetica-Bold",
    serif = "Times-Roman";
  const left = 44,
    w = doc.page.width - 88,
    right = left + w;
  let page = 0,
    y;
  function txt(
    value,
    x,
    top,
    width,
    size = 10,
    font = normal,
    color = ink,
    align = "left",
    space = 0,
  ) {
    doc
      .font(font)
      .fontSize(size)
      .fillColor(color)
      .text(String(value), x, top, { width, align, characterSpacing: space });
  }
  function line(top, x = left, end = right, color = rule) {
    doc
      .moveTo(x, top)
      .lineTo(end, top)
      .lineWidth(0.6)
      .strokeColor(color)
      .stroke();
  }
  function label(t, x, top, width, align = "left") {
    txt(t, x, top, width, 8, bold, gold, align, 1);
  }
  function height(t, width, size, font = normal) {
    return doc
      .font(font)
      .fontSize(size)
      .heightOfString(t, { width, characterSpacing: 0 });
  }
  function header() {
    page++;
    doc.rect(left, 29, w, 2.2).fill(wine);
    doc.image(logo, (doc.page.width - 100) / 2, 44, { width: 100 });
    const name=(d.shop?.name || "Khan’s Couture").toUpperCase();
    const size=Math.min(18,18*w/doc.font(serif).fontSize(18).widthOfString(name,{characterSpacing:1}));
    txt(name, left, 99, w, size, serif, wine, "center", 1);
    label("SALES INVOICE", left, 126, w, "center");
    line(130, 201, 245);
    line(130, 350, 394);
    line(152, left, right, gold);
    label("INVOICE NUMBER", left, 165, 215);
    txt(d.number, left, 180, 215, 11, bold);
    label("ISSUED", right - 235, 165, 235, "right");
    const issued =
      new Date(d.date).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }) + " IST";
    txt(issued, right - 235, 180, 235, 10, normal, ink, "right");
    line(203);
    txt(d.number + "    /    " + page, left, 781, w, 8, normal, gold, "right");
    y = 221;
  }
  function room(h, table = false) {
    if (y + h <= 755) return;
    doc.addPage();
    header();
    if (table) columns();
  }
  function columns() {
    doc.rect(left, y, w, 25).fill(cream);
    line(y);
    line(y + 25);
    label("ITEM", left + 8, y + 9, 210);
    label("QTY", 264, y + 9, 46, "center");
    label("UNIT PRICE", 312, y + 9, 104, "right");
    label("AMOUNT", 425, y + 9, 118, "right");
    y += 25;
  }
  header();
  label("BILL TO", left, y, 200);
  txt(d.buyer.name, left, y + 14, 325, 15, serif);
  const nameH = height(d.buyer.name, 325, 15, serif);
  const contact = [d.buyer.customerId, d.buyer.phone].filter(Boolean).join("  /  ");
  if (contact) txt(contact, left, y + 19 + nameH, 340, 10);
  doc
    .roundedRect(right - 108, y + 6, 108, 23, 11)
    .fill(d.due ? cream : "#eaf5ee");
  txt(
    d.cancelled ? "Cancelled" : !d.total
      ? "Returned"
      : d.due
        ? d.paid
          ? "Partially paid"
          : "Unpaid"
        : "Paid in full",
    right - 108,
    y + 13,
    108,
    9,
    bold,
    d.due ? gold : "#245640",
    "center",
  );
  y += Math.max(50, nameH + (contact ? 46 : 30));
  columns();
  for (const l of d.lines) {
    const meta =
      [l.sku, l.option].filter(Boolean).join("  ·  ") +
      (l.discount ? "\nLine discount " + money(l.discount) : "");
    const name = height(l.name, 205, 13, serif),
      h = name + height(meta, 205, 9) + 29;
    room(h, true);
    txt(l.name, left + 8, y + 12, 205, 13, serif);
    txt(meta, left + 8, y + name + 16, 205, 9, normal, "#725e53");
    txt(l.sellingUnit==="metre"?l.qty+" m":l.qty, 264, y + 15, 46, 10, normal, ink, "center");
    txt(money(l.unit), 310, y + 15, 106, 10, normal, ink, "right");
    txt(money(l.net), 423, y + 15, 120, 10, bold, ink, "right");
    y += h;
    line(y);
  }
  const summary = [["Items", d.gross - d.discount + d.billDiscount]];
  if (d.stitching) summary.push(["Stitching", d.stitching]);
  if (d.extra) summary.push(["Other charges", d.extra]);
  if (d.billDiscount) summary.push(["Bill discount", -d.billDiscount]);
  if (d.rate) summary.push(["Tax (" + d.rate / 100 + "%)", d.tax]);
  if (d.originalTotal != null)
    summary.push(["Adjustments", d.total - d.originalTotal]);
  const payments = Object.entries(d.payments);
  if (d.refunded) payments.push(["Refunds", -d.refunded]);
  const block = Math.max(summary.length, payments.length + 1) * 20;
  room(block + 163);
  y += 22;
  function pair(k, n, x, top, width, total = false) {
    txt(
      k,
      x,
      top,
      95,
      total ? 13 : 10,
      total ? bold : normal,
      total ? wine : ink,
    );
    txt(
      (n < 0 ? "- " : "") + money(Math.abs(n)),
      x + 74,
      top,
      width - 74,
      total ? 12 : 10,
      bold,
      total ? wine : ink,
      "right",
    );
  }
  label("PAYMENTS RECEIVED", left, y, 210);
  payments.forEach(([k, n], i) => pair(k, n, left, y + 20 * (i + 1), 218));
  summary.forEach(([k, n], i) => pair(k, n, 311, y + 20 * i, 240));
  y += block;
  line(y, left, left + 218);
  line(y, 311);
  pair(d.refunded ? "Net paid" : "Paid", d.paid, left, y + 11, 218, true);
  pair("Total", d.total, 311, y + 11, 240, true);
  y += 42;
  doc.rect(left, y, w, 42).fill(cream);
  line(y, left, right, gold);
  line(y + 42, left, right, gold);
  txt("Balance due", left + 12, y + 13, 200, 16, "Times-Bold", wine);
  txt(money(d.due), right - 222, y + 13, 210, 15, bold, wine, "right");
  y += 62;
  if (d.activity?.length) {
    room(55);
    label("INVOICE HISTORY", left, y, w);
    y += 18;
    const original = { ...d.payments };
    for (const e of d.activity)
      if (e.type === "payment") original[e.method] -= e.amount;
    const opening =
      Object.entries(original)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => k + " " + money(v))
        .join(" / ") || money(0);
    const history = [
      { date: d.date, description: "At sale   " + opening },
      ...d.activity.map((e) => {
        const detail =
          e.type === "payment"
            ? e.method + " received   " + money(e.amount)
            : (e.replacement ? "Exchange" : "Return") +
              "   " +
              e.qty +
              " x " +
              e.sku +
              "   Credit " +
              money(e.credit) +
              (e.replacement
                ? "   Replacement " +
                  e.replacement.sku +
                  " " +
                  money(e.replacement.credit)
                : "") +
              (e.refund ? "   " + e.method + " refund " + money(e.refund) : "");
        return {
          date: e.date,
          description:
            detail +
            (e.reference ? "   Ref. " + e.reference : "") +
            "   Due " +
            money(e.due),
        };
      }),
    ];
    for (const entry of history) {
      const h = Math.max(14, height(entry.description, w - 161, 9)) + 9;
      room(h);
      txt(
        new Date(entry.date).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          dateStyle: "medium",
          timeStyle: "short",
        }) + " IST",
        left,
        y,
        155,
        8,
        normal,
        gold,
      );
      txt(entry.description, left + 161, y, w - 161, 9);
      y += h;
    }
  }
  if (d.notes) {
    for (const part of d.notes.split(/\r?\n/)) {
      const h = height(part, w, 10) + 3;
      room(h);
      txt(part, left, y, w, 10);
      y += h;
    }
  }
  for(const part of [d.shop?.address,[d.shop?.phone,d.shop?.email].filter(Boolean).join(" · "),d.shop?.terms].filter(Boolean)){
    const h=height(part,w,10)+8;
    room(h);
    txt(part,left,y+4,w,10,normal,ink,"center");
    y+=h;
  }
  room(38);
  txt(
    "Thank you for choosing "+(d.shop?.name || "Khan’s Couture")+".",
    left,
    y + 14,
    w,
    13,
    "Times-Italic",
    gold,
    "center",
  );
  return doc;
}
