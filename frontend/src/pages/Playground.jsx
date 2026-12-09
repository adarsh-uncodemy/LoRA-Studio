import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";

export default function Playground() {
  const [params] = useSearchParams();
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(params.get("job") || "");
  const [prompt, setPrompt] = useState("");
  const [input, setInput] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [maxNewTokens, setMaxNewTokens] = useState(128);
  const [out, setOut] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/jobs").then((d) => {
      const done = d.jobs.filter((j) => j.status === "completed");
      setJobs(done);
      setJobId((cur) => cur || done[0]?._id || "");
    }).catch((e) => setError(e.message));
  }, []);

  const job = jobs.find((j) => j._id === jobId);

  const run = async (e) => {
    e.preventDefault();
    if (!job) return;
    setBusy(true);
    setError("");
    setOut({});
    const base = { prompt, input, temperature: Number(temperature), maxNewTokens: Number(maxNewTokens) };
    try {
      const [tuned, plain] = await Promise.all([
        api("/inference", { method: "POST", body: { ...base, jobId } }),
        api("/inference", { method: "POST", body: { ...base, baseModel: job.baseModel } }),
      ]);
      setOut({ tuned: tuned.text, base: plain.text });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2>Playground</h2>
      {!jobs.length && !error && <div className="card muted">Finish a training job to compare base vs fine-tuned output.</div>}
      {error && <div className="error">{error}</div>}
      {!!jobs.length && (
        <form className="card grid" onSubmit={run}>
          <label className="span2">Fine-tuned model
            <select value={jobId} onChange={(e) => setJobId(e.target.value)}>
              {jobs.map((j) => <option key={j._id} value={j._id}>{j.name} — {j.baseModel.split("/").pop()}</option>)}
            </select>
          </label>
          <label className="span2">Instruction
            <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
          </label>
          <label className="span2">Input (optional)
            <textarea rows={2} value={input} onChange={(e) => setInput(e.target.value)} />
          </label>
          <label>Temperature
            <input type="number" min="0" max="2" step="0.1" value={temperature} onChange={(e) => setTemperature(e.target.value)} />
          </label>
          <label>Max new tokens
            <input type="number" min="1" max="512" value={maxNewTokens} onChange={(e) => setMaxNewTokens(e.target.value)} />
          </label>
          <div className="span2"><button className="btn" disabled={busy}>{busy ? "Generating… (first call loads the model)" : "Generate"}</button></div>
        </form>
      )}
      {(out.tuned !== undefined) && (
        <div className="grid">
          <div className="card"><h3>Fine-tuned (LoRA)</h3><p className="answer">{out.tuned || "(empty)"}</p></div>
          <div className="card"><h3>Base model</h3><p className="answer">{out.base || "(empty)"}</p></div>
        </div>
      )}
    </>
  );
}
