import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { SemanaScreen } from './semana/SemanaScreen';
import { CuerpoScreen } from './cuerpo/CuerpoScreen';
import { photoStore } from './cuerpo/photoStore';
import { HoyContainer } from './hoy/HoyContainer';
import { AjustesScreen } from './ajustes/AjustesScreen';
import { EntrenoScreen } from './entreno/EntrenoScreen';
import { ComidaScreen } from './comida/ComidaScreen';
import { SettingsGate } from './ajustes/Onboarding';
import { AuthGate } from './data/auth';
import { isConfigured } from './data/supabase';
import { startAutoFlush } from './data/offlineQueue';
import { liveDeps } from './data/liveDeps';
import { syncPush } from './push/subscribe';
import { useEffect } from 'react';
import { installNoZoom } from './app/noZoom';
import { demoSemanaDeps, demoHoySource, demoAjustesDeps, demoEntrenoDeps, demoCuerpoDeps, demoComidaDeps } from './demo/demoDeps';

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
            cuerpo: <CuerpoScreen deps={deps.cuerpo} photos={photoStore} />,
            comida: <ComidaScreen deps={deps.comida} />,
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
        cuerpo: <CuerpoScreen deps={demoCuerpoDeps} photos={photoStore} />,
        comida: <ComidaScreen deps={demoComidaDeps} />,
        ajustes: <AjustesScreen deps={demoAjustesDeps} />,
      }} />
    </StrictMode>,
  );
}
