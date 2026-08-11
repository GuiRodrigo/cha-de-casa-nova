"use client";

import { useActionState } from "react";
import { saveEventSettings, saveSiteTexts, type SettingsState } from "@/app/admin/actions";

const initial: SettingsState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

function Feedback({ state }: { state: SettingsState }) {
  if (state.error) return <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>;
  if (state.warning) return <p role="status" className="text-sm font-semibold text-amber-700">{state.warning}</p>;
  if (state.ok) return <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>;
  return null;
}

export type EventDefaults = {
  eventDate: string; eventTime: string; address: string; mapsUrl: string; rsvpDeadline: string;
  coupleNames: string; welcomeText: string; message: string; giftGateMessage: string;
  pixMessage: string;
};

export function EventSettingsForm({ defaults }: { defaults: EventDefaults }) {
  const [eventState, eventAction, eventPending] = useActionState(saveEventSettings, initial);
  const [textState, textAction, textPending] = useActionState(saveSiteTexts, initial);

  return (
    <div className="flex flex-col gap-6">
      <form action={eventAction} className="flex flex-col gap-4">
        <h2 className="label-upper">Evento</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="eventDate" className="label-upper">Data</label>
            <input id="eventDate" name="eventDate" type="date" defaultValue={defaults.eventDate} className={inputCls} />
          </div>
          <div>
            <label htmlFor="eventTime" className="label-upper">Hora</label>
            <input id="eventTime" name="eventTime" type="time" defaultValue={defaults.eventTime} className={inputCls} />
          </div>
        </div>
        <div>
          <label htmlFor="address" className="label-upper">Endereço</label>
          <input id="address" name="address" defaultValue={defaults.address} className={inputCls} />
        </div>
        <div>
          <label htmlFor="mapsUrl" className="label-upper">Link do Maps (opcional)</label>
          <input id="mapsUrl" name="mapsUrl" inputMode="url" defaultValue={defaults.mapsUrl} placeholder="https://maps.app.goo.gl/…" className={inputCls} />
        </div>
        <div>
          <label htmlFor="rsvpDeadline" className="label-upper">Confirmar até</label>
          <input id="rsvpDeadline" name="rsvpDeadline" type="date" defaultValue={defaults.rsvpDeadline} className={inputCls} />
        </div>
        <Feedback state={eventState} />
        <button type="submit" disabled={eventPending} className="btn-primary">
          {eventPending ? "Salvando…" : "Salvar evento"}
        </button>
      </form>

      <form action={textAction} className="flex flex-col gap-4 border-t border-line pt-6">
        <h2 className="label-upper">Textos do site</h2>
        <div>
          <label htmlFor="coupleNames" className="label-upper">Nomes do casal</label>
          <input id="coupleNames" name="coupleNames" defaultValue={defaults.coupleNames} placeholder="Guilherme & Emanuelly" className={inputCls} />
        </div>
        <div>
          <label htmlFor="welcomeText" className="label-upper">Boas-vindas</label>
          <input id="welcomeText" name="welcomeText" defaultValue={defaults.welcomeText} className={inputCls} />
        </div>
        <div>
          <label htmlFor="message" className="label-upper">Recado do casal</label>
          <textarea id="message" name="message" defaultValue={defaults.message} rows={3} className={inputCls} />
        </div>
        <div>
          <label htmlFor="giftGateMessage" className="label-upper">Mensagem do link da lista de presentes</label>
          <textarea
            id="giftGateMessage"
            name="giftGateMessage"
            defaultValue={defaults.giftGateMessage}
            rows={2}
            placeholder="Para ver a lista de presentes, primeiro encontre o convite no seu nome aqui embaixo."
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="pixMessage" className="label-upper">Mensagem do Pix</label>
          <textarea
            id="pixMessage"
            name="pixMessage"
            defaultValue={defaults.pixMessage}
            rows={2}
            placeholder="Se preferir, você pode presentear com o valor que quiser via Pix."
            className={inputCls}
          />
        </div>
        <Feedback state={textState} />
        <button type="submit" disabled={textPending} className="btn-primary">
          {textPending ? "Salvando…" : "Salvar textos"}
        </button>
      </form>
    </div>
  );
}
