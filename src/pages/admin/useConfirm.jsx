import { useState } from "react";
import Sheet from "./Sheet.jsx";

export function useConfirm() {
  const [pending, setPending] = useState(null);
  function finish(answer) {
    pending.resolve(answer);
    setPending(null);
  }
  return {
    confirm: (message, { title = "Are you sure?", yes = "Yes", no = "No, go back" } = {}) => new Promise((resolve) => setPending({ message, title, yes, no, resolve })),
    confirmation: pending && <Sheet title={pending.title} onClose={() => finish(false)} footer={<><button className="admin-button" onClick={() => finish(false)}>{pending.no}</button><button className="switch-btn" onClick={() => finish(true)}>{pending.yes}</button></>}><p>{pending.message}</p></Sheet>,
  };
}
