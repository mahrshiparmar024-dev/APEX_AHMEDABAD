"use client";

import React, { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";

const COLLEGES_LIST = [
  { value: "", label: "General / Other" },
  { value: "10000000-0000-4000-8000-000000000001", label: "DAIICT (Host)" },
  { value: "10000000-0000-4000-8000-000000000002", label: "Nirma University" },
  { value: "10000000-0000-4000-8000-000000000003", label: "PDEU" },
  { value: "10000000-0000-4000-8000-000000000004", label: "LDCE" },
  { value: "10000000-0000-4000-8000-000000000005", label: "Ahmedabad University" },
  { value: "10000000-0000-4000-8000-000000000006", label: "CEPT University" },
  { value: "10000000-0000-4000-8000-000000000007", label: "GLS University" },
  { value: "10000000-0000-4000-8000-000000000008", label: "VGEC" },
  { value: "10000000-0000-4000-8000-000000000009", label: "Silver Oak University" },
];

export default function ContactPage() {
  const { pushToast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [collegeId, setCollegeId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          collegeId: collegeId || null,
          subject,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to submit support ticket.");
        return;
      }
      setTicketId(data.ticketId);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      pushToast({
        type: "success",
        title: "Support ticket logged",
        description: "Visible to the host tournament desk.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[720px] flex flex-col gap-8">
        <div className="border-b border-[var(--border)] pb-6">
          <p className="label-caps text-[var(--accent)] mb-2">
            PARTICIPANT SUPPORT
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            CONTACT & HELP DESK
          </h1>
          <p className="text-[16px] text-[var(--muted)] mt-2">
            Submit roster questions, ID verification queries, or schedule issues
            directly to the tournament operations queue.
          </p>
        </div>

        <Card>
          {ticketId ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-display text-[28px]">
                  SUPPORT TICKET RECEIVED
                </span>
              </div>
              <p className="font-mono-tabular text-[13px] text-[var(--muted)]">
                REFERENCE ID: {ticketId}
              </p>
              <p className="text-[15px] text-[var(--text)]">
                Our tournament desk will review your request and respond via
                email.
              </p>
              <div>
                <Button variant="secondary" onClick={() => setTicketId(null)}>
                  Submit Another Request
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Your Name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Input
                  label="Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <Select
                label="College"
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                options={COLLEGES_LIST}
              />

              <Input
                label="Subject"
                required
                placeholder="e.g. Substitute ID verification or match reschedule"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />

              <Textarea
                label="Details"
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                error={error ?? undefined}
              />

              <Button type="submit" loading={loading}>
                <Send className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                Submit Support Ticket
              </Button>
            </form>
          )}
        </Card>
      </div>
    </section>
  );
}
