'use strict';

(() => {
    const OFFICIAL_HOST = 'registro-unexum.salobarrera.dev';
    const PROJECT_ID = '6aab4b390038ed01d8cb';
    const APPWRITE_ENDPOINT = 'https://nyc.cloud.appwrite.io/v1';
    const URL_RETORNO = `https://${OFFICIAL_HOST}/`;
    const TEMP_SESSION_DURATION_SECONDS = 60;

    const USER_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;
    const SECRET_PATTERN = /^[^\s]{16,512}$/;

    function establecerVisibilidad(elemento, visible) {
        if (!elemento) {
            return;
        }
        elemento.classList.toggle('oculto', !visible);
        elemento.hidden = !visible;
    }

    function establecerMensaje(elemento, texto, tipo) {
        if (!elemento) {
            return;
        }
        elemento.innerText = texto;
        elemento.classList.remove('mensaje-exito', 'mensaje-error');
        if (tipo === 'exito') {
            elemento.classList.add('mensaje-exito');
        } else if (tipo === 'error') {
            elemento.classList.add('mensaje-error');
        }
    }

    // Defensa en profundidad: forzar HTTPS en el dominio oficial
    if (window.location.protocol === 'http:' && window.location.hostname === OFFICIAL_HOST) {
        window.location.replace(
            `https://${OFFICIAL_HOST}${window.location.pathname}${window.location.search}`
        );
        return;
    }

    const contenedorPrincipal = document.getElementById('contenedor-principal');
    const pantallaBloqueoFrame = document.getElementById('pantalla-bloqueo-frame');

    // Defensa anti-Clickjacking cuando el hosting estático no emite frame-ancestors
    if (window.top !== window.self) {
        establecerVisibilidad(contenedorPrincipal, false);
        establecerVisibilidad(pantallaBloqueoFrame, true);
        return;
    }

    const pantallaRegistro = document.getElementById('pantalla-registro');
    const pantallaReenvio = document.getElementById('pantalla-reenvio');
    const pantallaVerificacion = document.getElementById('pantalla-verificacion');

    const formRegistro = document.getElementById('form-registro');
    const btnRegistro = document.getElementById('btn-registro');
    const msgRegistro = document.getElementById('msg-registro');
    const inputRegNombre = document.getElementById('reg-nombre');
    const inputRegEmail = document.getElementById('reg-email');
    const inputRegPassword = document.getElementById('reg-password');

    const formReenvio = document.getElementById('form-reenvio');
    const btnReenvio = document.getElementById('btn-reenvio');
    const msgReenvio = document.getElementById('msg-reenvio');
    const inputRenEmail = document.getElementById('ren-email');
    const inputRenPassword = document.getElementById('ren-password');

    const tituloVerificacion = document.getElementById('titulo-verificacion');
    const msgVerificacion = document.getElementById('msg-verificacion');
    const btnFalloVerificacion = document.getElementById('btn-fallo-verificacion');

    const btnIrReenvio = document.getElementById('btn-ir-reenvio');
    const btnVolverRegistro = document.getElementById('btn-volver-registro');

    const pantallas = {
        'pantalla-registro': pantallaRegistro,
        'pantalla-reenvio': pantallaReenvio,
        'pantalla-verificacion': pantallaVerificacion,
    };

    function limpiarCamposSensibles() {
        if (inputRegPassword) {
            inputRegPassword.value = '';
        }
        if (inputRenPassword) {
            inputRenPassword.value = '';
        }
    }

    function cambiarPantalla(idActiva) {
        limpiarCamposSensibles();
        Object.entries(pantallas).forEach(([id, elemento]) => {
            establecerVisibilidad(elemento, id === idActiva);
        });
        if (idActiva === 'pantalla-registro') {
            btnRegistro.disabled = false;
            establecerMensaje(msgRegistro, '', null);
        } else if (idActiva === 'pantalla-reenvio') {
            btnReenvio.disabled = false;
            establecerMensaje(msgReenvio, '', null);
        }
    }

    btnIrReenvio.addEventListener('click', () => cambiarPantalla('pantalla-reenvio'));
    btnVolverRegistro.addEventListener('click', () => cambiarPantalla('pantalla-registro'));
    btnFalloVerificacion.addEventListener('click', () => cambiarPantalla('pantalla-reenvio'));

    if (typeof window.Appwrite === 'undefined') {
        establecerMensaje(
            msgRegistro,
            'No se pudo cargar el servicio de seguridad. Recarga la página e inténtalo de nuevo.',
            'error'
        );
        btnRegistro.disabled = true;
        btnReenvio.disabled = true;
        return;
    }

    const { Client, Account, ID } = window.Appwrite;
    const client = new Client()
        .setEndpoint(APPWRITE_ENDPOINT)
        .setProject(PROJECT_ID);
    const account = new Account(client);

    async function cerrarSesionActual() {
        try {
            await account.deleteSession({ sessionId: 'current' });
        } catch (_error) {
            // No hay sesión activa o ya fue revocada
        }
    }

    function obtenerMensajeError(flujo, error) {
        const code = error && typeof error.code === 'number' ? error.code : 0;
        const type = error && typeof error.type === 'string' ? error.type : '';

        if (code === 429 || type === 'general_rate_limit_exceeded') {
            return 'Has realizado demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
        }

        if (flujo === 'registro') {
            if (code === 409 || type === 'user_already_exists') {
                return 'No se pudo completar el registro con los datos proporcionados. Si ya tienes cuenta, inicia sesión en Unexum o solicita un nuevo correo de verificación.';
            }
            if (type === 'password_recently_used' || type === 'password_personal_data' || type === 'user_password_mismatch') {
                return 'La contraseña no cumple los requisitos de seguridad. Elige una contraseña más segura.';
            }
            if (code === 400 || type === 'general_argument_invalid') {
                return 'Revisa que el nombre, el correo electrónico y la contraseña (entre 8 y 256 caracteres) sean válidos.';
            }
            return 'No se pudo completar el registro en este momento. Inténtalo de nuevo más tarde.';
        }

        if (flujo === 'reenvio') {
            if (
                code === 401 ||
                code === 404 ||
                type === 'user_invalid_credentials' ||
                type === 'user_not_found'
            ) {
                return 'Credenciales inválidas. Verifica tu correo electrónico y contraseña.';
            }
            if (type === 'user_blocked') {
                return 'No se pudo procesar la solicitud para esta cuenta.';
            }
            return 'No se pudo enviar el correo de verificación en este momento. Inténtalo de nuevo más tarde.';
        }

        if (flujo === 'verificacion') {
            if (code === 400 || code === 401 || type === 'user_invalid_token' || type === 'general_argument_invalid') {
                return 'El enlace de verificación no es válido, ya fue utilizado o ha caducado.';
            }
            return 'No se pudo verificar la cuenta. Es probable que el enlace ya haya sido utilizado o haya caducado.';
        }

        return 'Ocurrió un error inesperado. Inténtalo de nuevo más tarde.';
    }

    // Lógica de enrutamiento para verificación de correo
    const urlParams = new URLSearchParams(window.location.search);
    const tieneParametrosVerificacion = urlParams.has('userId') || urlParams.has('secret');
    const userId = (urlParams.get('userId') || '').trim();
    const secret = (urlParams.get('secret') || '').trim();

    // Limpiar inmediatamente secretos de la barra de direcciones y del historial
    if (tieneParametrosVerificacion && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, document.title, window.location.pathname);
    }

    if (tieneParametrosVerificacion) {
        cambiarPantalla('pantalla-verificacion');

        if (!USER_ID_PATTERN.test(userId) || !SECRET_PATTERN.test(secret)) {
            tituloVerificacion.innerText = 'Fallo de Verificación';
            establecerMensaje(
                msgVerificacion,
                'El enlace de verificación está incompleto o no es válido.',
                'error'
            );
            establecerVisibilidad(btnFalloVerificacion, true);
        } else {
            account
                .updateEmailVerification({ userId, secret })
                .then(() => {
                    tituloVerificacion.innerText = '¡Cuenta Verificada!';
                    establecerMensaje(
                        msgVerificacion,
                        'Ya puedes cerrar el navegador e iniciar sesión en la aplicación Unexum.',
                        'exito'
                    );
                })
                .catch((error) => {
                    tituloVerificacion.innerText = 'Fallo de Verificación';
                    establecerMensaje(
                        msgVerificacion,
                        obtenerMensajeError('verificacion', error),
                        'error'
                    );
                    establecerVisibilidad(btnFalloVerificacion, true);
                });
        }
    }

    // Evento: Registro
    formRegistro.addEventListener('submit', async (event) => {
        event.preventDefault();
        btnRegistro.disabled = true;
        establecerMensaje(msgRegistro, 'Creando cuenta...', null);

        const nombre = inputRegNombre.value.trim();
        const email = inputRegEmail.value.trim();
        const password = inputRegPassword.value;

        if (!nombre || nombre.length > 128 || !email || email.length > 254 || password.length < 8 || password.length > 256) {
            establecerMensaje(
                msgRegistro,
                'Revisa que el nombre, el correo electrónico y la contraseña (entre 8 y 256 caracteres) sean válidos.',
                'error'
            );
            btnRegistro.disabled = false;
            return;
        }

        let sesionTemporalCreada = false;

        try {
            await cerrarSesionActual();
            await account.create({
                userId: ID.unique(),
                email,
                password,
                name: nombre,
            });
            await account.createEmailPasswordSession({
                email,
                password,
                duration: TEMP_SESSION_DURATION_SECONDS,
            });
            sesionTemporalCreada = true;
            await account.createEmailVerification({ url: URL_RETORNO });

            formRegistro.reset();
            establecerMensaje(
                msgRegistro,
                'Éxito. Revisa tu bandeja de entrada (y la carpeta Spam).',
                'exito'
            );
        } catch (error) {
            establecerMensaje(msgRegistro, obtenerMensajeError('registro', error), 'error');
            btnRegistro.disabled = false;
        } finally {
            if (sesionTemporalCreada) {
                await cerrarSesionActual();
            }
        }
    });

    // Evento: Reenviar correo de verificación
    formReenvio.addEventListener('submit', async (event) => {
        event.preventDefault();
        btnReenvio.disabled = true;
        establecerMensaje(msgReenvio, 'Autenticando...', null);

        const email = inputRenEmail.value.trim();
        const password = inputRenPassword.value;

        if (!email || email.length > 254 || !password || password.length > 256) {
            establecerMensaje(
                msgReenvio,
                'Credenciales inválidas. Verifica tu correo electrónico y contraseña.',
                'error'
            );
            btnReenvio.disabled = false;
            return;
        }

        let sesionTemporalCreada = false;

        try {
            await cerrarSesionActual();
            await account.createEmailPasswordSession({
                email,
                password,
                duration: TEMP_SESSION_DURATION_SECONDS,
            });
            sesionTemporalCreada = true;
            establecerMensaje(msgReenvio, 'Generando enlace...', null);
            await account.createEmailVerification({ url: URL_RETORNO });

            formReenvio.reset();
            establecerMensaje(
                msgReenvio,
                'Nuevo correo enviado. Revisa tu bandeja.',
                'exito'
            );
        } catch (error) {
            establecerMensaje(msgReenvio, obtenerMensajeError('reenvio', error), 'error');
            btnReenvio.disabled = false;
        } finally {
            if (sesionTemporalCreada) {
                await cerrarSesionActual();
            }
        }
    });
})();
