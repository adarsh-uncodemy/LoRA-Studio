import { Fragment, useEffect, useRef, useState } from "react";
import { api } from "../api.js";

export default function Datasets() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const fileRef = useRef();

  const load = () => api("/datasets").then((d) => setItems(d.datasets)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const upload = async (e) => {
    e.preventDefault();
    const file = fileRef.current.files[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    setError("");
    try {
      await api("/datasets", { method: "POST", form });
      fileRef.current.value = "";
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (!confirm("Delete this dataset?")) return;
    try { await api(`/datasets/${id}`, { method: "DELETE" }); load(); } catch (err) { setError(err.message); }
  };

  return (
    <>
      <h2>Datasets</h2>
      <form className="card row" onSubmit={upload}>
        <input type="file" accept=".jsonl,.json,.csv" ref={fileRef} required />
        <button className="btn" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
        <span className="muted small">
          .jsonl / .json / .csv with <code>instruction</code> (or prompt/question), optional <code>input</code>, and{" "}
          <code>output</code> (or response/answer). Min 5 rows, max 5 MB.
        </span>
      </form>
      {error && <div className="error">{error}</div>}
      <div className="card">
        <table>
          <thead><tr><th>Name</th><th>Rows</th><th>Uploaded</th><th /></tr></thead>
          <tbody>
            {items.map((d) => (
              <Fragment key={d._id}>
                <tr>
                  <td>{d.name}</td>
                  <td>{d.rows}</td>
                  <td>{new Date(d.createdAt).toLocaleString()}</td>
                  <td className="right">
                    <button className="btn ghost" onClick={() => setOpen(open === d._id ? null : d._id)}>Preview</button>
                    <button className="btn danger" onClick={() => remove(d._id)}>Delete</button>
                  </td>
                </tr>
                {open === d._id && (
                  <tr>
                    <td colSpan={4}><pre>{JSON.stringify(d.preview, null, 2)}</pre></td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!items.length && <tr><td colSpan={4} className="muted">No datasets yet — upload one above.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
