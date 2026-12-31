import MoreGarments, {extraGarments} from "./MoreGarments";
import { SiteImage } from "../media/Media";
import React, { useState, useEffect } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Check, ArrowRight, ClipboardList, Bookmark, UploadCloud, Ruler, X } from "lucide-react";
import Header from "../components/Header";
import { useCurrency } from "../context/CurrencyContext";
import { getWhatsAppNumber, validateWhatsAppNumber } from "../utils/whatsapp";
import { api } from "../services/api";
import { primaryImage } from "../storefront/catalogue";
import { Dialog, Photo, Foot, usePrice } from "./Common";
import { Picker, hex } from "./Picker";
import { SizeGuide, sizes } from "./SizeGuide";
import "./journal.css";
import { draft,latest,snapshot,owner,designKey } from "./drafts";
const steps = [
  "Details",
  "Design",
  "Fabric",
  "Colour",
  "Measurements",
  "Review",
];
const titles = [
  "Your details",
  "Your inspiration",
  "Choose your fabric",
  "Find your shade",
  "Your measurements",
  "Review your request",
];
const tips = [
  "Tell us a little about yourself and the occasion.",
  "Share a design you love or ask our team for guidance.",
  "Select a fabric or let us recommend one for your design.",
  "Select a part of your outfit, then choose any colour.",
  "Choose how you would like to share your size.",
  "Check your details before continuing to WhatsApp.",
];
const quotes = [
  "Made for you, from the first sketch.",
  "Every detail starts with an idea.",
  "The foundation of a beautiful fit.",
  "A palette of your own.",
  "Cut to your proportions.",
  "The finishing touches.",
];
const fabrics = [
  "Silk",
  "Organza",
  "Georgette",
  "Chiffon",
  "Velvet",
  "Cotton",
  "Crepe",
  "Net",
  "Other",
];
const modes = [
  "Choose a standard size",
  "Enter custom measurements",
  "Provide measurements later",
];
function Thumb({ file, remove }) {
  const [url, set] = useState();
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <button
      type="button"
      className="at-thumb"
      onClick={remove}
      aria-label={"Remove " + file.name}
    >
      <img src={url} alt={file.name} />
      <X size={16} />
    </button>
  );
}
function Upload({ title, files, change }) {
  const [error, set] = useState("");
  function add(input) {
    let next = [...files, ...input];
    if (
      next.length > 5 ||
      next.some(
        (f) =>
          !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
          f.size > 5 * 1024 * 1024,
      )
    )
      return set("Choose up to five JPG, PNG or WebP images, 5 MB each.");
    set("");
    change(next);
  }
  return (
    <>
      <label
        className="at-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        <UploadCloud />
        {title}
        <small>Choose or drop up to 5 images · 5 MB each</small>
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="at-chips">
        {files.map((f, i) => (
          <Thumb
            key={i}
            file={f}
            remove={() => change(files.filter((_, n) => n !== i))}
          />
        ))}
      </div>
    </>
  );
}
export default function Order({ bridal = false }) {
  const [q, setQuery] = useSearchParams();
  const { key } = useLocation();
  const [feedback, report] = useState(null);
  function finish(message) {
    report(message);
    // Replacing the entry also resets native file inputs and removes draft/piece links.
    setQuery({}, { replace: true });
    window.scrollTo(0, 0);
  }
  return <Flow key={key} bridal={bridal} q={q} feedback={feedback} report={report} finish={finish} />;
}
function Flow({ bridal, q, feedback, report, finish }) {
  const piece = q.get("piece"),
    key = designKey(bridal,piece);
  const [account]=useState(owner);
  const resumed = React.useRef(null);
  const { currency } = useCurrency(),
    format = usePrice();
  const [step, go] = useState(0),
    [values, set] = useState({
      Measurements: modes[2],
      Units: "in",
      Currency: currency,
    }),
    [tones, paint] = useState({}),
    [images, pics] = useState([]),
    [samples, refs] = useState([]);
  const [pieceData, select] = useState(null),
    [issue, problem] = useState(""),
    [saved, remember] = useState(null),
    [notice, tell] = useState(""),
    [saving, setSaving] = useState(false),
    [guide, show] = useState(q.has("guide"));

  const put = (name, v) => set((prev) => ({ ...prev, [name]: v }));
  const date = new Date(),
    today = new Date(+date - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  useEffect(() => {
    let active = true;
    api.get("/auth/profile").then(({data:u})=>{
      if(active)set(v=>({"Full name":u.username,"WhatsApp number":u.contactNumber,Email:u.email,Country:u.country,...v}));
    }).catch(()=>{});
    latest(key,q.get("draft"))
      .then((a) => {
        if (!active)return;
        remember(a);
        if(q.get("draft")){
          if(a)resume(a);
          else tell("This version is unavailable on the current device or account.");
        }
      })
      .catch(() => {});
    const controller = new AbortController();
    if (piece)
      api
        .get("/products/" + encodeURIComponent(piece), {
          signal: controller.signal,
        })
        .catch((err) => {
          if (err.response?.status !== 404) throw err;
          return api.get("/signatures/" + encodeURIComponent(piece), {
            signal: controller.signal,
          });
        })
        .then(({ data }) => {
          if (!active) return;
          const p = data.product || data;
          select(p);
          set((v) => ({
            ...v,
            Garment: v.Garment || p.title,
            Fabric: v.Fabric || p.fabric?.top || "Use selected fabric",
            "Original colour":
              v["Original colour"] || q.get("colour") || p.colours?.[0] || "",
          }));
        })
        .catch(() => {
          if (active)
            problem(
              "This piece could not be loaded. Please reselect your design.",
            );
        });
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, piece, q]);
  async function save() {
    if (saving) return;
    setSaving(true);
    tell("");
    try {
      const data = { step, values, tones, images, samples };
      if(account!==owner())throw Error();
      await snapshot(key,data);
      finish({
        draftSaved: true,
        title: "Draft saved",
        body: "Your details and any reference images are saved in this browser only. Open My enquiries on this device to resume your draft.",
      });
    } catch {
      report({
        title: "Draft not saved",
        body: "Your entries are still here. Check your browser’s storage permissions and available space, then try again.",
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }
  function jump(n) {
    tell("");
    go(n);
    window.scrollTo(0, 0);
  }
  function resume(saved) {
    resumed.current = saved.storageKey;
    set(saved.values);
    paint(saved.tones);
    pics(saved.images);
    refs(saved.samples);
    jump(saved.step);
    tell("Draft restored.");
  }
  const bridalDetails = bridal && step === 0,
    review = step === 5;
  function field(name, options, required = false, type = "text", hint = "") {
    const attrs = {
      value: values[name] || "",
      required,
      onChange: (e) => put(name, e.target.value),
    };
    return (
      <label key={name}>
        {name}
        {required ? " *" : ""}
        {options ? (
          <select {...attrs}>
            <option value="">Select</option>
            {options.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          <input
            {...attrs}
            type={type}
            placeholder={hint}
            maxLength={name === "Special instructions" ? 300 : 100}
            pattern={
              type === "tel"
                ? "[+]?[0-9 ]{7,22}"
                : required && type === "text"
                  ? ".*\\S.*"
                  : undefined
            }
            min={type === "date" ? today : type === "number" ? 0.1 : undefined}
            step={type === "number" ? "0.01" : undefined}
          />
        )}
      </label>
    );
  }
  const custom = values.Measurements === modes[1],
    standard = values.Measurements === modes[0];
  const measures = [
    "Shoulder",
    "Bust",
    "Waist",
    "Hip",
    "Armhole",
    "Sleeve length",
    "Front neck depth",
    "Back neck depth",
    "Shirt length",
    "Thigh",
    "Trouser length",
    "Ankle opening",
    "Inseam",
    "Bottom circumference",
    "Lehenga length",
  ];
  function measurements() {
    return (
      <>
        <div className="at-options">
          {modes.map((v) => (
            <label key={v}>
              <input
                type="radio"
                name="mode"
                checked={values.Measurements === v}
                onChange={() => put("Measurements", v)}
              />
              {v}
            </label>
          ))}
        </div>
        {standard ? (
          <div className="at-chips">
            {sizes.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={values.Size === v}
                onClick={() => put("Size", v)}
              >
                {v}
              </button>
            ))}
          </div>
        ) : custom ? (
          <>
            <h3>Body measurements</h3>
            <div className="at-chips">
              {["in", "cm"].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={values.Units === unit}
                  onClick={() => {
                    if (unit === values.Units) return;
                    let next = { ...values, Units: unit };
                    for (const k of measures)
                      if (next[k])
                        next[k] = String(
                          Math.round(
                            +next[k] * (unit === "cm" ? 2.54 : 1 / 2.54) * 100,
                          ) / 100,
                        );
                    set(next);
                  }}
                >
                  {unit}
                </button>
              ))}
            </div>
            <div className="at-pair compact">
              {measures.map((k) =>
                field(k, null, false, "number", values.Units),
              )}
            </div>
          </>
        ) : (
          <>
            <h3>We can take these later</h3>
            <p>
              Share your measurements after discussing the design. You can still
              request a quote today.
            </p>
          </>
        )}
        <button type="button" className="at-link" onClick={() => show(true)}>
          <Ruler /> Size chart &amp; measurement guide
        </button>
      </>
    );
  }
  const selected = pieceData
    ? {
        "Selected design": pieceData.title,
        "Product code": pieceData.productCode || pieceData._id,
        "Listed price": format(pieceData),
        "Product link":
          location.origin + "/product/" + encodeURIComponent(pieceData._id),
      }
    : {};
  const lines = Object.entries({ ...selected, ...values }).filter(
    ([k, v]) =>
      v &&
      ((!measures.includes(k) && k !== "Units") || custom) &&
      (k !== "Size" || standard) &&
      (k !== "Other fabric" || values.Fabric === "Other"),
  );
  const shades = Object.entries(tones).filter(([, v]) => v);
  const phone = getWhatsAppNumber(),
    files = [...images, ...samples],
    hasChat = validateWhatsAppNumber(phone);
  const message = [
    "Khan’s Couture · " +
      (bridal ? "Bridal consultation" : "Custom order enquiry"),
    ...lines.map(([k, v]) => k + " — " + v),
    ...shades.map(([k, v]) => k + " shade — " + hex(v)),
    files.length
      ? "Reference photos saved with enquiry — " + files.length
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  const [consent,setConsent]=useState(false);
  const attempt=React.useRef({});
  async function submitEnquiry(){
    if(saving || attempt.current.busy)return;
    if(piece&&!pieceData)return tell("Please reselect the original piece before submitting.");
    if(account!==owner())return tell("Your account changed. Reload before submitting.");
    const details=Object.fromEntries([...lines,...shades.map(([k,v])=>[k+" shade",hex(v)])]);
    const payload={kind:bridal?"bridal":"regular",consent,details};
    const fingerprint=JSON.stringify([payload,images.length,files.map(f=>[f.name,f.size,f.lastModified])]);
    if(attempt.current.fingerprint!==fingerprint || files.some((file,i)=>attempt.current.files?.[i]!==file))attempt.current={fingerprint,files,key:crypto.randomUUID()};
    attempt.current.busy=true;
    setSaving(true);
    const popup=hasChat ? window.open("about:blank","_blank") : null;
    if(popup)popup.opener=null;
    try{
      const submission={...payload,key:attempt.current.key};
      let body=submission;
      if(files.length){
        body=new FormData();
        body.append("payload",JSON.stringify({...submission,photoCount:files.length}));
        images.forEach(f=>body.append("design",f));
        samples.forEach(f=>body.append("colour",f));
      }
      const {data}=await api.post("/enquiries",body,files.length?
        {timeout:180000,headers:{"Content-Type":undefined}}:{timeout:20000});
      if(!data?.reference)throw Error();
      const gallery=files.length?"\nShowroom gallery (staff sign-in required)\n"+location.origin+"/admin?tab=custom&reference="+encodeURIComponent(data.reference):"";
      const link=hasChat && "https://wa.me/"+phone+"?text="+encodeURIComponent("Reference "+data.reference+"\n"+message+gallery);
      let bodyText = link ? "Tap Send in WhatsApp to share your message." : "The showroom has received your enquiry.";
      if (files.length) bodyText += " Your photos are saved for the showroom.";
      if (resumed.current) {
        try {
          await draft(resumed.current, "delete");
        } catch {
          bodyText += " The saved draft could not be removed from this device.";
        }
      }
      finish({ title: "Enquiry saved · " + data.reference, reference: data.reference, body: bodyText, link });
      // A closed or blocked popup cannot undo the confirmed enquiry.
      try { if (link && popup && !popup.closed) popup.location.href = link; } catch { /* Reopen via the confirmation. */ }
    }catch(e){
      popup?.close();
      report({title:"Save not confirmed",error:true,body:e.response?.data?.message||"Please retry with the same details. WhatsApp has not opened."});
    }finally{attempt.current.busy=false;setSaving(false)}
  }
  function advance(e) {
    e.preventDefault();
    if (review) return;
    if(step===0 && extraGarments(values).some(x=>!x.trim())) return tell("Enter a garment or remove the blank item.");
    if (step === 0 && !validateWhatsAppNumber(values["WhatsApp number"]))
      return tell("Please enter a valid WhatsApp number with country code.");
    if(bridalDetails && values["Preferred fitting date"] && values["Preferred fitting date"]>values["Needed by"])
      return tell("Choose a fitting on or before delivery.");
    if (bridalDetails && values["Needed by"] > values["Wedding date"])
      return tell("Choose a delivery date on or before the wedding.");
    if (
      step === 1 &&
      !images.length &&
      !values.Assistance &&
      !values["Special instructions"]?.trim()
    )
      return tell(
        "Add a reference, describe the design or ask for assistance.",
      );
    if (step === 2 && !values.Fabric)
      return tell("Choose a fabric or request a recommendation.");
    if ((step === 4 || bridalDetails) && standard && !values.Size)
      return tell("Choose your standard size.");
    if (
      (step === 4 || bridalDetails) &&
      custom &&
      !measures.some((k) => values[k])
    )
      return tell("Enter a measurement or choose to provide them later.");
    jump(bridalDetails ? 5 : step + 1);
  }
  const cover = bridal
    ? "bridal"
    : ["sketch", "design", "fabric", "embroidery", "pattern", "wrap"][step];
  return (
    <>
      <Header />
      <main className="at">
        <section className={"at-order atelier-flow"+(bridal?" bridal-flow":"")}>
          <div className="atelier-rail">
            <span>{bridal?"Bridal consultation":"Bespoke tailoring"}</span>
            <Link to="/my-atelier"><ClipboardList size={17}/> My enquiries &amp; drafts</Link>
          </div>
          {bridal && <div className="bridal-heading"><h1>The bridal atelier</h1><em>From your wedding date to your final fitting.</em>
          <p>{review?"02   /   Review your plans":"01   /   Your consultation"}</p></div>}
          {!bridal && (
            <>
              <h1>Create Your Own</h1>
              <em>Your imagination. Our craftsmanship.</em>
              <ol>
                {steps.map((t, i) => (
                  <li
                    key={t}
                    className={i < step ? "done" : ""}
                    aria-current={step === i ? "step" : undefined}
                  >
                    <button
                      type="button"
                      disabled={i >= step}
                      onClick={() => jump(i)}
                    >
                      <b>{i < step ? <Check size={17} /> : i + 1}</b>
                      <span>{t}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="at-mobile">
                Step {step + 1} of 6　/　{steps[step]}
              </p>
            </>
          )}
          <div className={"at-columns " + (bridal ? "at-bridal" : "")}>
            <aside>
              <SiteImage slot={"order-"+cover} src={"/kc/" + cover + ".webp"} alt="" />
              <span className="at-tag">Khan’s Couture　/　Atelier</span>
              <em>{bridal ? "Made to order in our atelier" : quotes[step]}</em>
            </aside>
            <form onSubmit={advance} key={step}>
              {bridalDetails && (
                <span className="at-tag">Bridal　/　Made to order</span>
              )}
              <h2>
                {bridalDetails ? "Your bridal consultation" : titles[step]}
              </h2>
              <p>
                {bridalDetails
                  ? "Share your plans and we’ll help shape your bridal look."
                  : tips[step]}
              </p>
              {saved && (!piece || pieceData) && (
                <div className="at-row at-draft">
                  <button type="button" disabled={saving} onClick={()=>resume(saved)}>
                    Resume saved draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      try {
                        await draft(saved.storageKey||key, "delete");
                        remember(await latest(key));
                        tell("Saved copy deleted.");
                      } catch {
                        tell("Unable to delete draft.");
                      }
                    }}
                  >
                    Delete draft
                  </button>
                </div>
              )}
              {piece && !pieceData && (
                <p>
                  {issue || "Loading your selected piece…"}{" "}
                  <Link className="at-under" to="/custom-order">
                    Start from scratch
                  </Link>
                </p>
              )}
              {pieceData && (
                <div className="at-selected">
                  <Photo src={primaryImage(pieceData)} alt="" />
                  <div>
                    <h3>{pieceData.title}</h3>
                    {format(pieceData)} · {values.Fabric}{" "}
                    {values["Original colour"]}
                    <p>Stitching quoted separately.</p>
                  </div>
                </div>
              )}
              {step === 0 && (
                <>
                  <div className="at-pair">
                    {field("Full name", null, true)}
                    {field(
                      "WhatsApp number",
                      null,
                      true,
                      "tel",
                      "Include country code",
                    )}
                    <small>Use your account’s WhatsApp number with its country code.</small>
                    {field("Email", null, false, "email")}
                    {field("Country", null, true)}
                    {field("City", null, true)}
                    {field("Needed by", null, bridal, "date")}
                    {field(
                      "Garment",
                      null,
                      true,
                      "text",
                      bridal ? "Bridal lehenga" : "Embroidered suit",
                    )}
                    <MoreGarments values={values} set={set}/>
                    {field("Occasion", null, false, "text", "Wedding guest")}
                    {field("Budget", null, false, "number")}
                    {field("Currency", ["CAD", "USD", "INR"])}
                    {bridalDetails && (
                      <>
                        {field("Wedding date", null, true, "date")}
                        {field("Function")}
                        {field("Wedding city")}
                        {field("Preferred fitting date",null,false,"date")}
                        {field("Bridal silhouette")}
                        {field("Additional outfits or events")}
                        {field("Colour theme")}
                        {field("Embroidery")}
                        {field("Matching dupatta", [
                          "Single",
                          "Double",
                          "None",
                          "Please advise",
                        ])}
                        {field("Consultation", [
                          "WhatsApp message",
                          "WhatsApp video call",
                          "In person",
                        ])}
                      </>
                    )}
                  </div>
                  {bridalDetails && (
                    <>
                      <Upload
                        title="Upload bridal inspiration"
                        files={images}
                        change={pics}
                      />
                      {field("Special instructions")}
                      <h3>Measurements</h3>
                      {measurements()}
                    </>
                  )}
                </>
              )}
              {step === 1 && (
                <>
                  <Upload
                    title="Upload design references"
                    files={images}
                    change={pics}
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={!!values.Assistance}
                      onChange={(e) =>
                        put(
                          "Assistance",
                          e.target.checked ? "Design help requested" : "",
                        )
                      }
                    />{" "}
                    I need design assistance
                  </label>
                  <div className="at-pair">
                    {["Silhouette", "Neckline", "Sleeves", "Embroidery"].map(
                      (k) => field(k),
                    )}
                  </div>
                  {field("Special instructions")}
                </>
              )}
              {step === 2 && (
                <>
                  <small>
                    Images are illustrative. We’ll confirm the fabric with you.
                  </small>
                  <div className="at-fabrics">
                    {[
                      ...new Set([
                        ...fabrics,
                        ...(pieceData
                          ? [pieceData.fabric?.top || "Use selected fabric"]
                          : []),
                      ]),
                    ].map((v, i) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => put("Fabric", v)}
                        aria-pressed={values.Fabric === v}
                      >
                        <span
                          style={{
                            backgroundPosition:
                              (i % 3) * 50 +
                              "% " +
                              (Math.floor(i / 3) % 3) * 50 +
                              "%",
                          }}
                        />
                        {v}
                        {values.Fabric === v && <Check size={17} />}
                      </button>
                    ))}
                  </div>
                  <label>
                    <input
                      type="radio"
                      checked={values.Fabric === "Please recommend"}
                      onChange={() => put("Fabric", "Please recommend")}
                    />{" "}
                    Recommend a fabric for me
                  </label>
                  {values.Fabric === "Other" &&
                    field("Other fabric", null, true)}
                  {field("Fabric preference")}
                </>
              )}
              {step === 3 && (
                <>
                  <Picker tones={tones} set={paint} />
                  {field(
                    "Colour notes",
                    null,
                    false,
                    "text",
                    "Describe a shade or finish (optional)",
                  )}
                  <p>Colours may look different on fabric.</p>
                  <Upload
                    title="Upload a colour reference"
                    files={samples}
                    change={refs}
                  />
                </>
              )}
              {step === 4 && measurements()}
              {review && (!piece || pieceData) && (
                <>
                  <dl>
                    {lines.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                    {shades.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>
                          <i style={{ background: hex(v) }} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="at-chips">
                    {files.map((file, i) => (
                      <Thumb
                        key={i}
                        file={file}
                        remove={() =>
                          i < images.length
                            ? pics(images.filter((_, j) => j !== i))
                            : refs(
                                samples.filter(
                                  (_, j) => j !== i - images.length,
                                ),
                              )
                        }
                      />
                    ))}
                  </div>
                  {!!files.length && (
                    <p>
                      We’ll save your {files.length} reference photo{files.length===1?"":"s"} with this enquiry for the showroom. {hasChat && "WhatsApp will include a staff-only gallery link."}
                    </p>
                  )}

                  <p>{hasChat && "We save your enquiry before opening WhatsApp. Tap Send there to share your message. "}This does not place an order.</p>
                  <label style={{display:"flex",gap:10,alignItems:"center"}}>
                    <input type="checkbox" style={{width:18,height:18}} checked={consent} disabled={saving} onChange={e=>setConsent(e.target.checked)}/>
                    You may follow up on this enquiry by WhatsApp or phone.
                  </label>
                  <button type="button" className="at-btn" disabled={saving} onClick={submitEnquiry}>
                    {saving?(files.length?"Saving photos…":"Saving…"):hasChat?"Save & open WhatsApp":"Submit enquiry"}
                  </button>
                  {hasChat && <details>
                    <summary>Message preview</summary>
                    <pre>{message}</pre>
                  </details>}
                </>
              )}
              {notice && <p role="status">{notice}</p>}
              <div className="at-next">
                {step > 0 && (
                  <button
                    type="button"
                    className="at-btn line"
                    onClick={() => jump(bridal ? 0 : step - 1)}
                  >
                    Back
                  </button>
                )}
                {!review && (
                  <button className="at-btn" disabled={!!piece && !pieceData}>
                    {bridal
                      ? "Review bridal enquiry"
                      : "Next · " + steps[step + 1]}
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={saving}
                className="at-link"
                onClick={save}
              >
                <Bookmark /> {saving ? "Saving…" : "Save & continue later"}
              </button>
              <small>
                Includes your details and images on this browser only.
              </small>
            </form>
          </div>
        </section>
        <Foot />
        {feedback && (
          <Dialog title={feedback.title} close={() => report(null)}>
            <section style={{ textAlign: "center", justifyItems: "center" }}>
              {feedback.error ? <X size={32} /> : <Check size={32} />}
              <h2>{feedback.title}</h2>
              {feedback.reference && <Link className="at-link" to={"/my-atelier?reference=" + encodeURIComponent(feedback.reference)}>Track my enquiry <ArrowRight size={16}/></Link>}
              {feedback.draftSaved && <Link className="at-link" to="/my-atelier?view=drafts">View saved drafts <ArrowRight size={16}/></Link>}
              {feedback.link && <a className="at-link" target="_blank" rel="noreferrer" href={feedback.link}>Open WhatsApp again</a>}
              <p role={feedback.error ? "alert" : "status"}>{feedback.body}</p>
              <button
                type="button"
                className="at-btn"
                onClick={() => report(null)}
              >
                {feedback.error ? "Continue editing" : "Done"}
              </button>
            </section>
          </Dialog>
        )}
        {guide && <SizeGuide close={() => show(false)} />}
      </main>
    </>
  );
}
