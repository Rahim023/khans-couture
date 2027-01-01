import {ask} from "../components/Confirm";
import { useShop } from "../business/shop";
import { SiteImage } from "../media/Media";
import BackButton from "../components/BackButton";
import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
} from "lucide-react";
import CountrySelect from "../components/CountrySelect";
import { api } from "../services/api";
import Google from "./Google";
import CodeSlot from "./CodeSlot";
import "./access.css";
const countries = [
  "Canada",
  "USA",
  "India",
  "UK",
  "Australia",
  "Germany",
  "France",
  "Other",
];
const EMAIL_DOMAIN_TYPOS = {
  "gmial.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cmo": "gmail.com",
  "gmail.co": "gmail.com",
  "hotnail.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
};
const postalPatterns = {
  Canada: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
  USA: /^\d{5}(-\d{4})?$/,
  India: /^[1-9][0-9]{5}$/,
  UK: /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i,
  Australia: /^\d{4}$/,
  Germany: /^\d{5}$/,
  France: /^\d{5}$/,
  Other: /^.{2,12}$/,
};
const titles = {
  login: [
    "Welcome back",
    "Your designs, fittings and orders await.",
    "Sign in",
  ],
  signup: [
    "Join the atelier",
    "Save your designs and follow your orders.",
    "Create account",
  ],
  forgot: [
    "Forgot password?",
    "Enter the email you use at Khan’s Couture.",
    "Send reset code",
  ],
  reset: [
    "A fresh start",
    "Check your inbox for a code. It expires in 10 minutes.",
    "Reset password",
  ],
  verify: [
    "Check your inbox",
    "Enter the six-digit code from your email.",
    "Verify & sign in",
  ],
  complete: [
    "A few details",
    "Complete your Google profile for measurements and delivery.",
    "Finish registration",
  ],
  link: [
    "Connect Google",
    "Enter your current boutique password once to connect this Google account.",
    "Connect & sign in",
  ],
};
export default function Access({ signup = false }) {
  const [newsletter,chooseNewsletter]=useState(true);
  const shop=useShop();
  const start = signup ? "signup" : "login",
    navigate = useNavigate();
  const { state } = useLocation();
  const destination = state?.reviewPath;
  const returnTo = typeof state?.returnTo === "string" && /^\/(?![\/\\])/.test(state.returnTo)
    && !/[\x00-\x1f]/.test(state.returnTo) ? state.returnTo : null;
  const afterLogin = destination === "/reviews" ? "/reviews" : typeof destination === "string" && /^\/(product|signature)\/[^/?#]+#reviews$/.test(destination) ? destination : "/account";
  const [mode, setMode] = useState(start),
    [values, set] = useState({}),
    [error, fail] = useState(""),
    [note, notify] = useState(""),
    [busy, wait] = useState(false),
    [show, reveal] = useState({}),
    [credential, hold] = useState(""),
    [seconds, tick] = useState(0);
  const [title, subtitle, cta] = titles[mode],
    profile = ["signup", "complete"].includes(mode),
    password = ["signup", "reset"].includes(mode),
    otp = ["verify", "reset"].includes(mode),
    regular = ["login", "signup"].includes(mode);
  const email = (values.email || "").trim().toLowerCase();
  useEffect(() => {
    if (seconds > 0) {
      const t = setTimeout(() => tick(seconds - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [seconds]);
  function change(k, v) {
    set((old) => ({ ...old, [k]: v }));
    fail("");
    notify("");
  }
  function move(to, next = { email }, message = "") {
    setMode(to);
    set(next);
    fail("");
    notify(message);
    reveal({});
    if (!["complete", "link"].includes(to)) hold("");
  }
  async function enter({ token, ...user }, subscribe=false) {
    if (!token) throw Error();
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("token", token);
    if(subscribe) {
      try{await api.post("/newsletter/subscribe",{consent:true,signup:true},{timeout:10000})}
      catch{await ask("Your account is ready. We couldn’t confirm your newsletter subscription. You can try again in the footer.","Continue","Account created",true)}
    }
    window.dispatchEvent(new Event("kc-session"));
    navigate(returnTo || (user.isAdmin || user.role === "admin" ? "/admin" : afterLogin), {
      replace: true,
    });
  }
  async function run(fn) {
    if (busy) return;
    wait(true);
    fail("");
    notify("");
    try {
      await fn();
    } catch (e) {
      const data = e.response?.data;
      if (data?.requiresVerification)
        move("verify", { email }, "Request another code if you need one.");
      else
        fail(
          data?.message ||
            "We couldn’t complete that request. Please try again.",
        );
    } finally {
      wait(false);
    }
  }
  async function google(token, extra = {}, subscribe=false) {
    const { data } = await api.post("/auth/google", {
      credential: token,
      ...extra,
    });
    if (data.complete || data.link) {
      hold(token);
      move(data.link ? "link" : "complete", {
        email: data.email,
        username: data.username || "",
      });
    } else await enter(data,subscribe);
  }
  async function resend() {
    await api.post(
      mode === "verify" ? "/auth/resend-verification" : "/auth/forgot-password",
      { email },
    );
    tick(60);
    notify("If eligible, a new code will arrive shortly.");
  }
  function submit(e) {
    const subscribe=e.nativeEvent.submitter?.value==="newsletter" && newsletter && (mode==="verify"||mode==="complete");
    e.preventDefault();
    const {
      username,
      phone,
      country,
      postalCode,
      password: pass,
      confirm,
      code,
    } = values;
    if (
      profile &&
      (!country || !postalPatterns[country]?.test(postalCode?.trim()))
    )
      return fail("Select your country and check your postal code.");
    if (
      password &&
      (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(pass) ||
        new TextEncoder().encode(pass).length > 72)
    )
      return fail(
        "Use 8 or more characters with uppercase, lowercase and a number, up to 72 bytes.",
      );
    if (password && pass !== confirm) return fail("Passwords do not match.");
    const suggestion = EMAIL_DOMAIN_TYPOS[email.split("@")[1]];
    if (mode === "signup" && suggestion)
      return fail("Check the email domain. Did you mean " + suggestion + "?");
    run(async () => {
      if (mode === "complete")
        return google(credential, {
          profile: { username, phone, country, postalCode },
        },subscribe);
      if (mode === "link") return google(credential, { password: pass });
      if (mode === "forgot") {
        await resend();
        return move(
          "reset",
          { email },
          "If eligible, a code will arrive shortly.",
        );
      }
      if (mode === "reset") {
        await api.post("/auth/reset-password", { email, code, password: pass });
        return move(
          "login",
          { email },
          "Password updated. Sign in with your new password.",
        );
      }
      if (mode === "signup") {
        const { data } = await api.post("/auth/register", {
          email,
          password: pass,
          username,
          phone,
          country,
          postalCode,
        });
        if (data.emailSent === false) {
          tick(0);
          return move("verify", { email }, data.message);
        }
        tick(60);
        return move("verify");
      }
      const { data } =
        mode === "verify"
          ? await api.post("/auth/verify-email", { email, code })
          : await api.post("/auth/login", { email, password: pass });
      await enter(data,subscribe);
    });
  }
  function field(name, label, type = "text", auto = name) {
    const secret = type === "password";
    return (
      <label className={"ka-" + name}>
        {label}
        <span className="ka-field">
          {mode === "login" &&
            (secret ? <LockKeyhole size={17} /> : <Mail size={17} />)}
          <input
            name={name}
            placeholder={
              {
                username: "Your name",
                phone: "+91 00000 00000",
                email: "name@example.com",
                postalCode: "PIN or ZIP code",
                password: password ? "Create password" : "Enter your password",
                confirm: "Repeat password",
              }[name]
            }
            type={secret && show[name] ? "text" : type}
            autoComplete={auto}
            value={values[name] || ""}
            required
            onChange={(e) => change(name, e.target.value)}
          />
          {secret && (
            <button
              type="button"
              aria-label={
                (show[name] ? "Hide " : "Show ") + label.toLowerCase()
              }
              onClick={() => reveal((old) => ({ ...old, [name]: !old[name] }))}
            >
              {show[name] ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </span>
      </label>
    );
  }
  return (
    <main className={"ka ka-" + mode}>
      <SiteImage slot={["forgot","reset"].includes(mode)?"reset":start}
        className="ka-photo"
        src="/kc/hero.webp"
        alt=""
        fetchpriority="high"
      />
      <BackButton className="ka-back" label />
      <div className="ka-caption">
        <span>Made to measure</span>
        <p>
          Fashion as unique
          <br />
          as <i>you are.</i>
        </p>
      </div>
      <section className="ka-body" key={mode} aria-labelledby="access-title">
        <Link className="ka-brand" to="/">
          <SiteImage slot="mark" src="/kc/monogram.png" width="109" height="50" alt="" />
          Khan’s Couture
        </Link>
        <h1 id="access-title">{title}</h1>
        <p>{subtitle}</p>
        {regular && (
          <Google onCredential={(token) => run(() => google(token))} />
        )}
        <form onSubmit={submit}>
          <fieldset className={profile ? "ka-grid" : undefined} disabled={busy}>
            {profile && field("username", "Full name", "text", "name")}
            {profile && field("phone", "Phone number", "tel", "tel")}
            {regular || mode === "forgot" ? (
              field("email", "Email address", "email")
            ) : (
              <strong>{email}</strong>
            )}
            {otp && (
              <>
                <CodeSlot
                  value={values.code || ""}
                  onChange={(v) => change("code", v)}
                />
                <button
                  className="ka-link"
                  type="button"
                  disabled={seconds > 0}
                  onClick={() => run(resend)}
                >
                  {seconds ? "Resend in " + seconds + "s" : "Resend code"}
                </button>
              </>
            )}
            {profile && (
              <div className="ka-pair">
                <div>
                  <span id="ka-country">Country</span>
                  <CountrySelect
                    id="signup-country"
                    countries={countries}
                    value={values.country || ""}
                    onChange={(v) => change("country", v)}
                  />
                </div>
                {field("postalCode", "Postal code", "text", "postal-code")}
              </div>
            )}
            {(regular || mode === "reset" || mode === "link") &&
              field(
                "password",
                mode === "reset" ? "New password" : "Password",
                "password",
                password ? "new-password" : "current-password",
              )}
            {password && (
              <>
                <p className="ka-hint">
                  8+ characters with uppercase, lowercase and a number.
                </p>
                {field(
                  "confirm",
                  "Confirm password",
                  "password",
                  "new-password",
                )}
              </>
            )}
            {mode === "login" && (
              <button
                className="ka-link"
                type="button"
                onClick={() => move("forgot")}
              >
                Forgot password?
              </button>
            )}
            {profile && <label style={{display:"flex",alignItems:"center",gap:9,gridColumn:"1/-1"}}>
              <input type="checkbox" style={{width:17,height:17,accentColor:"#521d28"}} checked={newsletter} onChange={e=>chooseNewsletter(e.target.checked)}/>
              Subscribe to our newsletter
            </label>}
            {newsletter && (mode==="complete" || (signup && mode==="verify")) && <small style={{gridColumn:"1/-1"}}>Optional · New collections, offers and invitations from {shop.name}, {shop.address}. {shop.email} Unsubscribe anytime.</small>}
            {error && <p role="alert">{error}</p>}
            {note && <p role="status">{note}</p>}
            <button className="ka-cta">
              {busy ? "Please wait…" : newsletter && (mode==="complete" || (signup && mode==="verify")) ? (mode==="verify" ? "Verify only" : "Create account only") : cta}
              <ArrowRight size={18} />
            </button>
            {newsletter && (mode==="complete" || (signup && mode==="verify")) && <button type="submit" value="newsletter" className="ka-link" style={{gridColumn:"1/-1",padding:"10px",border:"1px solid #bc9770"}}>{mode==="verify"?"Verify":"Create account"} &amp; subscribe to emails</button>}
          </fieldset>
        </form>
        <div className="ka-switch">
          {regular ? (
            <>
              {signup ? "Already a member?" : "New to Khan’s Couture?"}{" "}
              <Link state={state} to={signup ? "/login" : "/signup"}>
                {signup ? "Sign in" : "Create account"}
              </Link>
            </>
          ) : (
            <button disabled={busy} onClick={() => move(start)}>
              <ArrowLeft className="inline" size={15} /> Back to{" "}
              {signup ? "registration" : "sign in"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
