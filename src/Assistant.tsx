import { useRef, useState, useEffect } from "react";
import { Sparkles, Send, ShieldCheck } from "lucide-react";
import {
  advice,
  topic,
  danger,
  themes,
  stopMedia,
  tags,
  type Tag,
  type Resource,
} from "./model";
import { api } from "./api";
import { SymbolArt } from "./Art";
type Props = { cloud: boolean; urgent: () => void };
type ResponseData = { reply: string; tags: Tag[]; urgent?: boolean };
export function ConsentPreview({
  text,
  send,
  cancel,
}: {
  text: string;
  send: () => void;
  cancel: () => void;
}) {
  return (
    <div className="notice">
      <strong>Review before sending to Google Gemini</strong>
      <blockquote>{text}</blockquote>
      <p>
        Only this text is included. Google may retain or review it under its API
        terms. Remove identifying details first.
      </p>
      <div className="actions">
        <button className="primary" onClick={send}>
          Send this once
        </button>
        <button className="secondary" onClick={cancel}>
          Keep local
        </button>
      </div>
    </div>
  );
}
function Player({
  id,
  video,
  title,
}: {
  id: string;
  video?: boolean;
  title: string;
}) {
  const [error, fail] = useState(false),
    ref = useRef<HTMLMediaElement | null>(null);
  const props = {
    src: "/media/" + id + (video ? ".mp4" : ".mp3"),
    preload: "none",
    controls: true,
    "aria-label": title,
    onError: () => fail(true),
    onPlay: () =>
      document.querySelectorAll("video,audio").forEach((el) => {
        if (el !== ref.current) (el as HTMLMediaElement).pause();
      }),
  };
  return (
    <div className="player">
      <div className="flex items-center justify-between">
        <small>
          {title} · {video ? "18" : "36"}s
        </small>
        <button
          onClick={() => {
            const m = ref.current!;
            m.pause();
            m.currentTime = 0;
          }}
          className="text"
          aria-label={"Stop " + title}
        >
          Stop
        </button>
      </div>
      {video ? (
        <video
          {...props}
          playsInline
          poster={"/media/" + id + ".webp"}
          ref={(v) => {
            ref.current = v;
          }}
        />
      ) : (
        <audio
          {...props}
          ref={(v) => {
            ref.current = v;
          }}
        />
      )}
      {error && (
        <p role="alert">
          Playback unavailable.{" "}
          <button
            className="text"
            onClick={() => {
              fail(false);
              ref.current?.load();
            }}
          >
            Retry
          </button>
        </p>
      )}
    </div>
  );
}
type Message = {
  question: string;
  reply: string;
  source: string;
  retry?: boolean;
};
function ChatMessage({
  item,
  media,
  retry,
}: {
  item: Message;
  media: Resource["media"];
  retry: () => void;
}) {
  const calm =
      media === "dusk" ||
      (media !== "dew" &&
        ["sleep", "connection"].includes(topic(item.question))),
    id = calm ? "dusk" : "dew";
  return (
    <>
      <p className="student">{item.question}</p>
      <div className="reply">
        <small>{item.source}</small>
        <p>{item.reply}</p>
        {item.retry && (
          <button className="text" onClick={retry}>
            Review & retry
          </button>
        )}
        <div className="players">
          <Player id={id} title={calm ? "Evening keys" : "A quiet morning"} />
          <Player
            video
            id={id}
            title={calm ? "Violet tide" : "Soft horizons"}
          />
        </div>
      </div>
    </>
  );
}
export function SuggestionAssistant({
  cloud,
  urgent,
  media,
}: Props & { media: Resource["media"] }) {
  const [messages, setMessages] = useState<Message[]>([]),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, review] = useState(false);
  const task = useRef<AbortController | null>(null);
  function cancel() {
    task.current?.abort();
    task.current = null;
    setBusy(false);
    review(false);
  }
  useEffect(
    () => () => {
      task.current?.abort();
      stopMedia();
    },
    [],
  );
  async function send(remote = false) {
    const q = text.trim();
    if (busy || !q || q.length > 600) return;
    if (danger(q)) {
      urgent();
      return;
    }
    review(false);
    const m: Message = {
      question: q,
      reply: advice[topic(q)],
      source: "Ember · Local guidance",
    };
    if (remote && cloud) {
      setBusy(true);
      const ac = new AbortController();
      task.current = ac;
      try {
        const r = await api<ResponseData>(
          "suggestions",
          { text: q, consent: true },
          "POST",
          ac.signal,
        );
        if (ac.signal.aborted) return;
        if (r.urgent) {
          urgent();
          return;
        }
        if (!r.reply) throw Error();
        m.reply = r.reply;
        m.source = "Google Gemini";
      } catch {
        if (ac.signal.aborted) return;
        m.source = "Cloud unavailable · Local guidance";
        m.retry = true;
      } finally {
        if (!ac.signal.aborted) setBusy(false);
      }
    }
    setMessages((prev) => [...prev, m]);
    setText("");
  }
  return (
    <section className="assistant">
      <div className="section-title">
        <span className="notebook">
          <SymbolArt i={4} />
          <Sparkles size={16} />
        </span>
        <h3>Suggestion</h3>
        {(messages.length > 0 || text) && (
          <button
            className="text"
            onClick={() => {
              cancel();
              setText("");
              setMessages([]);
              stopMedia();
            }}
          >
            Clear conversation
          </button>
        )}
      </div>
      <p className="subtle">
        Private to this page. Questions stay out of your check-ins and brief.{" "}
        {cloud
          ? "Review each question before using Gemini."
          : "Local guidance only."}
      </p>
      {messages.length === 0 && (
        <div className="starters">
          {[
            "How can I manage exam stress?",
            "How can I wind down for sleep?",
            "I feel disconnected.",
            "My workload feels heavy.",
          ].map((q) => (
            <button
              key={q}
              onClick={() => {
                setText(q);
                review(false);
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {messages.map((m, i) => (
          <ChatMessage
            key={i}
            item={m}
            media={media}
            retry={() => {
              setText(m.question);
              review(true);
            }}
          />
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="question">Ask a wellness question</label>
        <textarea
          id="question"
          value={text}
          rows={2}
          disabled={busy}
          maxLength={600}
          placeholder="What’s on your mind today?"
          onChange={(e) => {
            review(false);
            setText(e.target.value);
          }}
        />
        <div className="actions">
          {busy ? (
            <>
              <span role="status">Waiting for Gemini…</span>
              <button type="button" className="secondary" onClick={cancel}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button className="primary" disabled={!text.trim() || preview}>
                <Send size={16} />
                Send
              </button>
              {cloud && (
                <button
                  className="secondary"
                  disabled={!text.trim()}
                  type="button"
                  onClick={() => (danger(text) ? urgent() : review(true))}
                >
                  Review question for Gemini
                </button>
              )}
              <small>{text.length}/600</small>
            </>
          )}
        </div>
      </form>
      {preview && (
        <ConsentPreview
          text={text.trim()}
          send={() => void send(true)}
          cancel={() => void send()}
        />
      )}
    </section>
  );
}
export function JournalEditor({
  value,
  set,
  confirmed,
  add,
  urgent,
  cloud,
  stored,
}: Props & {
  value: string;
  set: (s: string) => void;
  confirmed: Tag[];
  add: (t: Tag) => void;
  stored: boolean;
}) {
  const [candidates, show] = useState<Tag[]>([]),
    [preview, review] = useState(false),
    [note, say] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => {
    show([]);
    say("");
    review(false);
    return () => task.current?.abort();
  }, [value]);
  async function suggest(remote = false) {
    if (danger(value)) {
      urgent();
      return;
    }
    review(false);
    task.current?.abort();
    const local = themes(value);
    if (!remote) {
      show(local);
      say(
        local.length
          ? "Local suggestions · Choose any to confirm"
          : "No matches. You can pick your own tags.",
      );
      return;
    }
    const ac = new AbortController();
    task.current = ac;
    say("Waiting for Gemini…");
    try {
      const res = await api<ResponseData>(
        "themes",
        { text: value, consent: true },
        "POST",
        ac.signal,
      );
      if (ac.signal.aborted) return;
      if (res.urgent) {
        urgent();
        return;
      }
      show(res.tags.filter((t) => tags.includes(t)));
      say("Gemini · " + res.reply);
    } catch {
      if (!ac.signal.aborted) {
        show(local);
        say("Cloud unavailable · Local suggestions");
      }
    }
  }
  return (
    <details className="reflection">
      <summary>
        <ShieldCheck size={18} />
        Private reflection · Optional
      </summary>
      <p className="subtle">
        {stored
          ? "Your account stores this text when you save."
          : "This text stays in your session."}{" "}
        Excluded from the brief.
      </p>
      <textarea
        aria-label="Private reflection"
        value={value}
        maxLength={1500}
        rows={4}
        onChange={(e) => set(e.target.value)}
      />
      <div className="actions">
        <button
          disabled={!value.trim()}
          className="secondary"
          onClick={() => void suggest()}
        >
          Suggest Tags
        </button>
        {cloud && (
          <button
            className="text"
            disabled={!value.trim()}
            onClick={() => (danger(value) ? urgent() : review(true))}
          >
            Review reflection for Gemini
          </button>
        )}
        <small>{value.length}/1500</small>
      </div>
      {preview && (
        <ConsentPreview
          text={value}
          send={() => void suggest(true)}
          cancel={() => void suggest()}
        />
      )}
      {note && <p role="status">{note}</p>}
      <div className="starters">
        {candidates.map((t) => (
          <button
            key={t}
            disabled={confirmed.includes(t)}
            onClick={() => add(t)}
          >
            {confirmed.includes(t) ? "Confirmed" : "Add"} · {t}
          </button>
        ))}
      </div>
    </details>
  );
}
