//! Sorties audio : appareil par défaut de Windows et accès de la webview à leurs noms.

use serde::Serialize;

#[derive(Serialize)]
pub struct OutputDevice {
    pub name: String,
    pub bluetooth: bool,
}

#[cfg(windows)]
pub fn default_device() -> Option<OutputDevice> {
    use windows::Win32::{
        Devices::FunctionDiscovery::{
            PKEY_DeviceInterface_FriendlyName, PKEY_Device_DeviceDesc, PKEY_Device_EnumeratorName,
            PKEY_Device_FriendlyName,
        },
        Foundation::PROPERTYKEY,
        Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator},
        System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ},
    };
    // SAFETY : appels COM standards ; les interfaces sont libérées par leur Drop.
    unsafe {
        // Volontairement jamais « désinitialisé » : le thread du pool est réutilisé.
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia).ok()?;
        let store = device.OpenPropertyStore(STGM_READ).ok()?;
        let read = |key: &PROPERTYKEY| {
            store.GetValue(key).ok().map(|v| v.to_string()).filter(|s| !s.is_empty())
        };
        let bluetooth = read(&PKEY_Device_EnumeratorName).is_some_and(|e| e.to_uppercase().starts_with("BTH"));
        // En Bluetooth, le nom du produit est celui de l'interface ; ailleurs, c'est celui du pilote.
        let short = if bluetooth { &PKEY_DeviceInterface_FriendlyName } else { &PKEY_Device_DeviceDesc };
        Some(OutputDevice { name: read(short).or_else(|| read(&PKEY_Device_FriendlyName))?, bluetooth })
    }
}

#[cfg(not(windows))]
pub fn default_device() -> Option<OutputDevice> {
    None
}

/// La webview ne donne la liste des sorties audio qu'aux pages ayant la permission
/// « microphone ». On l'accorde à notre seule origine ; le micro n'est jamais ouvert.
#[cfg(windows)]
pub async fn allow_device_names(window: &tauri::WebviewWindow) -> Result<(), String> {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{
            ICoreWebView2Profile4, ICoreWebView2_13, COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
            COREWEBVIEW2_PERMISSION_STATE_ALLOW,
        },
        SetPermissionStateCompletedHandler,
    };
    use windows::core::{Interface, HSTRING};

    let origin = window.url().map_err(|e| e.to_string())?.origin().ascii_serialization();
    let (tx, mut rx) = tauri::async_runtime::channel::<Result<(), String>>(1);
    window
        .with_webview(move |webview| {
            let done = tx.clone();
            // SAFETY : exécuté sur le thread de la webview, comme l'exige WebView2.
            let started = unsafe {
                (|| -> windows::core::Result<()> {
                    let core = webview.controller().CoreWebView2()?.cast::<ICoreWebView2_13>()?;
                    core.Profile()?.cast::<ICoreWebView2Profile4>()?.SetPermissionState(
                        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
                        &HSTRING::from(origin),
                        COREWEBVIEW2_PERMISSION_STATE_ALLOW,
                        &SetPermissionStateCompletedHandler::create(Box::new(move |result| {
                            let _ = done.try_send(result.map_err(|e| e.to_string()));
                            Ok(())
                        })),
                    )
                })()
            };
            if let Err(e) = started {
                let _ = tx.try_send(Err(e.to_string()));
            }
        })
        .map_err(|e| e.to_string())?;
    rx.recv().await.unwrap_or_else(|| Err("webview fermée".into()))
}

#[cfg(not(windows))]
pub async fn allow_device_names(_: &tauri::WebviewWindow) -> Result<(), String> {
    Ok(())
}
