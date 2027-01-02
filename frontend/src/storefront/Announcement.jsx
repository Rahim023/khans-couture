import React, { useState, useEffect } from "react";
import { api, publicApi } from "../services/api";

const path = "/assets/announcement";
function useAnnouncement() {
  const [value, setValue] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    publicApi
      .get(path, { signal: controller.signal })
      .then(({ data }) => {
        if (typeof data?.text !== "string" || typeof data.visible !== "boolean")
          throw Error();
        setValue(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return [value, setValue, failed];
}
export function Announcement() {
  const [value] = useAnnouncement();
  return value?.visible ? (
    <div className="kc-announcement">{value.text}</div>
  ) : null;
}
export function AnnouncementEditor() {
  const [value, setValue, failed] = useAnnouncement();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (failed)
    return (
      <p role="alert">
        Cannot load the announcement. Check the API and reload.
      </p>
    );
  if (!value) return <p>Loading announcement…</p>;
  function change(patch) {
    setValue({ ...value, ...patch });
    setMessage("");
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { data } = await api.put(path, value);
      setValue(data);
      setMessage(
        "Saved. Visitors will see the change on their next page load.",
      );
    } catch (error) {
      setMessage(
        error.response?.data?.message || "Unable to save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="max-w-3xl rounded-2xl border bg-white p-6">
      <fieldset disabled={busy} className="space-y-5">
        <label className="block">
          Storefront announcement
          <input
            className="my-2 block w-full rounded-lg border p-3"
            required
            maxLength={120}
            value={value.text}
            onChange={(e) => change({ text: e.target.value })}
          />
          {value.text.length}/120
        </label>
        <label className="block">
          <input
            type="checkbox"
            checked={value.visible}
            onChange={(e) => change({ visible: e.target.checked })}
          />{" "}
          Show above the storefront navigation
        </label>
        <p>Preview</p>
        <div className="kc-announcement">{value.text}</div>
        <button
          disabled={!value.text.trim()}
          className="rounded-lg bg-[#551927] px-6 py-3 text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save announcement"}
        </button>
      </fieldset>
      <p className="mt-4" role="status">
        {message}
      </p>
    </form>
  );
}
