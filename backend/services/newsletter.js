import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Subscriber from "../models/NewsletterSubscriber.js";
import { getEmailTransporter } from "../config/emailConfig.js";
import { readBusiness } from "./businessSettings.js";
import { database } from "./inventory.js";

const styles = {
  collection: [
    "The new collection",
    "The collection",
    "Explore the collection",
    "#501a29",
    "#faf5ec",
    "/products",
  ],
  bridal: [
    "Bridal appointments",
    "The bridal salon",
    "Request a consultation",
    "#39212a",
    "#fff5f4",
    "/bridal-enquiry",
  ],
  offer: [
    "Private offer",
    "The private edit",
    "Shop the edit",
    "#133f36",
    "#faf6e9",
    "/products",
  ],
  invitation: [
    "Showroom invitation",
    "An invitation",
    "Visit Khan’s Couture",
    "#222021",
    "#f6efe3",
    "/",
  ],
  letter: [
    "Atelier letter",
    "A note from our atelier",
    "Discover more",
    "#684536",
    "#fbf5ef",
    "/",
  ],
};
export const designs = Object.entries(styles).map(
  ([key, [label, , cta, color, , path]]) => ({ key, label, color, cta, path }),
);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const site = "https://khanscouture.com";
export function campaignInput(body) {
  const {
    template,
    subject,
    title,
    message,
    detail = "",
    image = "",
    cta,
    path,
  } = body || {};
  if (
    typeof image !== "string" ||
    image.length > 1200 ||
    (image &&
      !/^https:\/\/res\.cloudinary\.com\/[a-zA-Z0-9_-]+\/image\/upload\/[^\\\s<>"']+$/.test(
        image,
      ))
  )
    return null;
  if (
    !Object.hasOwn(styles, template) ||
    typeof template !== "string" ||
    [
      [subject, 120],
      [title, 90],
      [message, 2400],
      [cta, 44],
      [path, 450],
    ].some(([s, n]) => typeof s !== "string" || !s.trim() || s.length > n) ||
    typeof detail !== "string" ||
    detail.length > 120 ||
    /[\r\n]/.test(subject) ||
    !/^\/(?!\/)[\w./?&=%#-]*$/.test(path)
  )
    return null;
  return {
    template,
    subject: subject.trim(),
    title,
    message,
    detail,
    image,
    cta,
    path,
  };
}
export async function brand() {
  const { values } = await readBusiness(database());
  return {
    address: values.address || "Nawanshahr, Punjab, India",
    email: values.email || "khanscouture.business@gmail.com",
  };
}
export function render(c, b, token = "preview") {
  const [, kicker, , ink, paper] = styles[c.template];
  const link = site + c.path,
    leave = site + "/unsubscribe#" + token;
  const feature = c.detail
    ? '<div style="margin:22px 0;padding:15px;border:1px solid #bd9c65;color:' +
      ink +
      ';font:18px Georgia,serif;letter-spacing:1px">' +
      esc(c.detail) +
      "</div>"
    : "";
  const letter = c.template === "letter";
  const picture = c.image
    ? `<tr><td><img width="580" style="width:100%;max-width:580px;height:auto;display:block" src="${esc(c.image)}" alt="${esc(c.title)}"></td></tr>`
    : "";
  const bridal = c.template === "bridal",
    invitation = c.template === "invitation";
  const html = `<!doctype html><html><body style="margin:0;background:#eee9e3"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 8px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;text-align:center;background:${paper};color:${ink};font:16px Georgia,serif">
 <tr><td style="padding:28px 10px 23px;border-top:4px solid #b79561;letter-spacing:4px;font-size:17px">KHAN’S COUTURE</td></tr>
 ${bridal ? picture : ""}
 <tr><td style="padding:42px 22px;background:${ink};color:#fffaf1;${invitation ? "border:6px double #c6a26c;" : ""}"><div style="color:#ecd6b3;letter-spacing:3px;text-transform:uppercase;font:11px Arial">${kicker}</div><div style="font-size:24px;margin:14px">✧</div><h1 style="margin:0;font:${bridal ? "italic" : "normal"} 36px/1.18 Georgia,serif;overflow-wrap:anywhere">${esc(c.title)}</h1></td></tr>
 ${bridal ? "" : picture}
 <tr><td style="padding:14px 28px 36px">${c.template === "offer" ? feature : ""}<p style="text-align:${letter ? "left" : "center"};font:17px/1.7 Georgia,serif;overflow-wrap:anywhere">${esc(c.message).replaceAll("\n", "<br>")}</p>${letter ? "<p style='font:italic 21px Georgia'>With love, Khan’s Couture</p>" : ""}${c.template !== "offer" ? feature : ""}
 ${invitation ? `<p style="font:italic 18px Georgia">${esc(b.address)}</p>` : ""}
 <a href="${esc(link)}" style="display:inline-block;background:${ink};color:white;font:13px Arial;letter-spacing:1px;text-decoration:none;padding:16px 26px">${esc(c.cta)}</a></td></tr>
 <tr><td style="border-top:1px solid #d8c7af;padding:22px;font:12px/1.8 Arial;color:#62564c">Khan’s Couture · ${esc(b.address)}<br>${esc(b.email)}<br><a style="color:${ink}" href="${leave}">Unsubscribe from promotional emails</a></td></tr></table></td></tr></table></body></html>`;
  return {
    subject: c.subject,
    html,
    text: [
      kicker,
      c.title,
      c.message,
      c.detail,
      c.cta + " " + link,
      "Khan’s Couture",
      b.address,
      b.email,
      "Unsubscribe " + leave,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
export async function subscribe(user, source) {
  const email = user.email.toLowerCase().trim();
  const token = randomUUID();
  const old = await Subscriber.findOne({ email });
  if (old?.active) return;
  await Subscriber.updateOne(
    { email },
    { $set: { active: true, source, consentedAt: new Date(), token } },
    { upsert: true },
  );
  const welcome = {
    template: "letter",
    subject: "Welcome to Khan’s Couture",
    title: "Welcome to our atelier",
    message:
      "You’re on the list for new collections, private offers and invitations from our Nawanshahr showroom.",
    cta: "Visit the boutique",
    path: "/",
  };
  void brand()
    .then((b) =>
      getEmailTransporter().sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: email,
        ...render(welcome, b, token),
      }),
    )
    .catch(() => console.warn("Newsletter welcome unavailable"));
}
export const jobs = () =>
  mongoose.connection.db.collection("newsletterCampaigns");
let running = false;
export async function deliver() {
  if (running) return;
  running = true;
  try {
    while (true) {
      const job = await jobs().findOneAndUpdate(
        { pending: { $ne: [] }, "pending.0": { $exists: true } },
        { $pop: { pending: -1 } },
        {
          sort: { createdAt: 1 },
          returnDocument: "before",
          includeResultMetadata: false,
        },
      );
      if (!job) break;
      const id = job.pending[0];
      let outcome = "failed";
      try {
        const person = await Subscriber.findOne({
          _id: id,
          active: true,
          consentedAt: { $lte: job.createdAt },
        }).lean();
        if (!person?.token) outcome = "skipped";
        else {
          const result = await getEmailTransporter().sendMail({
            from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
            to: person.email,
            ...render(job.content, job.brand, person.token),
          });
          if (!result.rejected?.length) outcome = "sent";
        }
      } catch {}
      await jobs().updateOne(
        { _id: job._id },
        {
          $inc: { [outcome]: 1 },
          ...(outcome === "failed" ? { $push: { failures: id } } : {}),
        },
      );
    }
  } catch {
    console.warn("Newsletter queue paused until next check");
  } finally {
    running = false;
  }
}
