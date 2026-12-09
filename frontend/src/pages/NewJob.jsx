import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";

const defaults = { epochs: 3, learningRate: 0.0002, batchSize: 4, loraR: 8, loraAlpha: 16, loraDropout: 0.05, maxLength: 256 };

export default function NewJob() {
  const nav = useNavigate();
  const [datasets, setDatasets] = useState([]);
  const [models, setModels] = useState([]);
  const [form, setForm] = useState({ name: "", datasetId: "", baseModel: "", ...defaults });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api("/datasets"), api("/config")])
      .then(([d, c]) => {
        setDatasets(d.datasets);
        setModels(c.models);
        setForm((f) => ({ ...f, datasetId: d.datasets[0]?._id || "", baseModel: c.models[0] || "" }));
      })
      .catch((e) => setError(e.message));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api("/jobs", { method: "POST", body: form });
      nav(`/jobs/${d.job._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const num = (k, label, step = "any") => (
    <label>{label}<input type="number" step={step} value={form[k]} onChange={set(k)} required /></label>
  );

  if (!error && datasets.length === 0 && models.length) {
    return <div className="card">You need a dataset first. <Link to="/datasets">Upload one →</Link></div>;
  }

  return (
    <>
      <h2>New fine-tune</h2>
      <form className="card grid" onSubmit={submit}>
        <label className="span2">Job name (optional)<input value={form.name} onChange={set("name")} /></label>
        <label>Dataset
          <select value={form.datasetId} onChange={set("datasetId")} required>
            {datasets.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.rows} rows)</option>)}
          </select>
        </label>
        <label>Base model
          <select value={form.baseModel} onChange={set("baseModel")} required>
            {models.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        {num("epochs", "Epochs", 1)}
        {num("learningRate", "Learning rate")}
        {num("batchSize", "Batch size", 1)}
        {num("maxLength", "Max sequence length", 1)}
        {num("loraR", "LoRA rank (r)", 1)}
        {num("loraAlpha", "LoRA alpha", 1)}
        {num("loraDropout", "LoRA dropout", 0.01)}
        {error && <div className="error span2">{error}</div>}
        <div className="span2"><button className="btn" disabled={busy}>{busy ? "Submitting…" : "Start training"}</button></div>
        <p className="muted small span2">
          Training runs on the trainer service (CPU by default; GPU if available). The first run downloads the base model.
        </p>
      </form>
    </>
  );
}
