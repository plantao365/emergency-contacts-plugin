import { useEffect, useState } from 'react';
import { api, FormSection, usePermissions } from '@plantao365/web-sdk';
import { apiPath, PERMISSION, type Contact } from './types';

/** Slot `profile.sections`: os contatos da equipe ativa, só leitura e só com `contact:view`. */
export function ProfileContacts() {
  const canView = usePermissions().can(PERMISSION.view);
  const [items, setItems] = useState<Contact[] | null>(null);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    api
      .get<{ contacts: Contact[] }>(apiPath('/contacts'), controller.signal)
      .then((r) => setItems(r.contacts))
      // Falha aqui não deve atrapalhar o perfil: a seção só não aparece.
      .catch(() => undefined);
    return () => controller.abort();
  }, [canView]);

  if (!canView || items === null) return null;
  return (
    <FormSection
      title="Contatos de emergência"
      description="Quem acionar em incidente nesta equipe."
    >
      {items.length === 0 ? (
        <p className="muted">Nenhum contato cadastrado.</p>
      ) : (
        <ul className="ec-list">
          {items.map((c) => (
            <li key={c.id}>
              <strong>{c.name}</strong>
              {c.role && <span className="muted"> · {c.role}</span>}
              <span className="ec-phone">{c.phone}</span>
            </li>
          ))}
        </ul>
      )}
    </FormSection>
  );
}
