import { useRef, useState } from 'react';
import { OPENAI_BASE_URL, PROVIDER_INFO, PROVIDERS, type Provider, type Settings } from '../ai/settings.ts';
import { count, isoDate } from '../domain/format.ts';
import { REPOSITORY } from '../domain/types.ts';
import { extractJson, parseTexts, problemsOf } from '../domain/validate.ts';
import { STORAGE_FAILED, store, useStore } from '../store.ts';
import { downloadJson } from '../ui/browser.ts';
import { ConfirmButton } from '../ui/ConfirmButton.tsx';
import { Icon } from '../ui/Icon.tsx';
import { PageHead, Problems } from '../ui/layout.tsx';
import { toast } from '../ui/toast.tsx';

export function SettingsView() {
  return (
    <>
      <PageHead
        title="Réglages"
        lead="Correction par un modèle avec ta propre clé, sauvegarde et suppression des données. Tes textes et ta clé restent dans ce navigateur, sauf quand tu lances une correction."
      />
      <ApiSection />
      <DataSection />
      <p className="about">
        TCF Écrit est un logiciel libre, sans lien avec France Éducation International.{' '}
        <a href={REPOSITORY} target="_blank" rel="noreferrer">
          Code source sur GitHub
        </a>
        .
      </p>
    </>
  );
}

function ApiSection() {
  const { settings } = useStore();
  const info = PROVIDER_INFO[settings.provider];
  const update = (patch: Partial<Settings>) => {
    if (!store.setSettings({ ...settings, ...patch })) toast(STORAGE_FAILED);
  };
  const changeProvider = (provider: Provider) => update({ provider, apiKey: '', model: PROVIDER_INFO[provider].models[0] ?? '' });

  return (
    <>
      <h2 className="section-title">Correction avec ta clé API</h2>
      <div className="card form">
        <label>
          <span>Fournisseur</span>
          <select value={settings.provider} onChange={(e) => changeProvider(e.target.value as Provider)}>
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_INFO[p].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Clé API</span>
          <input
            type="password"
            value={settings.apiKey}
            onChange={(e) => update({ apiKey: e.target.value })}
            placeholder={info.keyHint}
            autoComplete="off"
            spellCheck={false}
          />
          <small>
            <a href={info.keysUrl} target="_blank" rel="noreferrer">
              Créer une clé
            </a>
            . L’usage est facturé par le fournisseur sur ton compte.
          </small>
        </label>
        <label>
          <span>Modèle</span>
          <input
            type="text"
            value={settings.model}
            onChange={(e) => update({ model: e.target.value })}
            list="models"
            placeholder="Identifiant du modèle"
            autoComplete="off"
            spellCheck={false}
          />
          <datalist id="models">
            {info.models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </label>
        {settings.provider === 'openai' && (
          <label>
            <span>Adresse de l’API</span>
            <input
              type="url"
              value={settings.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value })}
              placeholder={OPENAI_BASE_URL}
              autoComplete="off"
              spellCheck={false}
            />
            <small>Tout service compatible avec l’API Chat Completions : OpenAI, OpenRouter, un modèle local.</small>
          </label>
        )}
        <p className="note">
          La clé est enregistrée en clair dans ce navigateur et n’est envoyée qu’au fournisseur choisi, avec tes textes, quand tu lances une correction. Elle
          n’est jamais incluse dans l’export. Sur un ordinateur partagé, supprime-la après usage.
        </p>
        {settings.apiKey && (
          <footer>
            <button type="button" className="link danger" onClick={() => update({ apiKey: '' })}>
              Supprimer la clé
            </button>
          </footer>
        )}
      </div>
    </>
  );
}

function DataSection() {
  const { texts } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<string[]>([]);

  const importFile = async (source: File) => {
    setProblems([]);
    try {
      const parsed = parseTexts(extractJson(await source.text()));
      if (!parsed.texts.length) return setProblems(parsed.problems.length ? parsed.problems : ['Le fichier ne contient aucun texte.']);
      if (!store.importTexts(parsed.texts)) return toast(STORAGE_FAILED);
      setProblems(parsed.problems);
      toast(`${count(parsed.texts.length, 'texte importé', 'textes importés')}`);
    } catch (error) {
      setProblems(problemsOf(error));
    }
  };

  return (
    <>
      <h2 className="section-title">Tes données</h2>
      <div className="card form">
        <p>
          {count(texts.length, 'texte enregistré', 'textes enregistrés')} dans ce navigateur. Vider les données du site les efface : fais une sauvegarde de
          temps en temps.
        </p>
        <div className="form-actions">
          <button type="button" className="btn" disabled={!texts.length} onClick={() => downloadJson({ version: 1, texts }, `tcf-ecrit-${isoDate()}.json`)}>
            <Icon name="download" />
            Exporter en JSON
          </button>
          <button type="button" className="btn" onClick={() => file.current?.click()}>
            <Icon name="upload" />
            Importer
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const source = e.target.files?.[0];
              if (source) void importFile(source);
              e.target.value = '';
            }}
          />
        </div>
        <Problems title="Problèmes d’import" items={problems} />
        <footer>
          <ConfirmButton
            label="Tout effacer"
            question="Effacer les textes, les sujets, la session en cours et la clé API ?"
            confirmLabel="Tout effacer"
            onConfirm={() => toast(store.clear() ? 'Données effacées' : STORAGE_FAILED)}
          />
        </footer>
      </div>
    </>
  );
}
