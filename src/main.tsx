import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { SemanaScreen } from './semana/SemanaScreen';
import { HoyContainer } from './hoy/HoyContainer';
import { AjustesScreen } from './ajustes/AjustesScreen';
import { EntrenoScreen } from './entreno/EntrenoScreen';
import { SettingsGate } from './ajustes/Onboarding';
import { AuthGate } from './data/auth';
import { isConfigured } from './data/supabase';
import { startAutoFlush } from './data/offlineQueue';
import { liveDeps } from './data/liveDeps';
import { syncPush } from './push/subscribe';
import { useEffect } from 'react';
import { installNoZoom } from './app/noZoom';
import { demoSemanaDeps, demoHoySource, demoAjustesDeps, demoEntrenoDeps } from './demo/demoDeps';

/** Dentro de la sesión: re-sincroniza la suscripción push al abrir la app. */
function PushSync() {
  useEffect(() => { syncPush().catch(() => undefined); }, []);
  return null;
}

installNoZoom(document);

const root = createRoot(document.getElementById('root')!);

if (isConfigured()) {
  const deps = liveDeps();
  startAutoFlush(deps.send);
  root.render(
    <StrictMode>
      <AuthGate>
        <PushSync />
        <SettingsGate deps={deps.ajustes}>
          <App screens={{
            hoy: <HoyContainer source={deps.hoy} />,
            semana: <SemanaScreen deps={deps.semana} />,
            entreno: <EntrenoScreen deps={deps.entreno} />,
            ajustes: <AjustesScreen deps={deps.ajustes} />,
          }} />
        </SettingsGate>
      </AuthGate>
    </StrictMode>,
  );
} else {
  root.render(
    <StrictMode>
      <div style={{ background: '#fff3d6', color: '#7a5300', fontSize: 12, padding: '6px 12px', textAlign: 'center' }}>Modo demostración · los datos no se guardan</div>
      <App screens={{
        hoy: <HoyContainer source={demoHoySource} />,
        semana: <SemanaScreen deps={demoSemanaDeps} />,
        entreno: <EntrenoScreen deps={demoEntrenoDeps} />,
        ajustes: <AjustesScreen deps={demoAjustesDeps} />,
      }} />
    </StrictMode>,
  );
}
