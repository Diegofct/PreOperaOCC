# Despliegue — procedimiento

Cómo sale este proyecto de `localhost`. Es un guion para seguir de arriba abajo, con la
reversa de cada paso escrita antes de ejecutarlo (spec 014, RF-10).

> **La regla que manda sobre todas:** en ese VPS ya corre otro proyecto y **no se puede
> caer**. Por eso hay un paso que se repite después de cada cambio al proxy: *comprobar
> primero el dominio del vecino*. Si el vecino no responde, se deshace y se para.

**Lo que ya está hecho** (T1–T4, en el repositorio): la entrada del servidor, la imagen,
el compose y el perfil de compilación del APK. Aquí empieza lo que toca máquinas.

---

## Cómo está montado de verdad *(comprobado el 2026-09-23)*

> Lo que sigue **no es el plan, es la máquina**. Se levantó mirando el VPS con Diego, y
> corrige varias cosas que este documento daba por supuestas cuando se escribió el 19 de
> septiembre. Léelo antes que nada: el procedimiento de los pasos 0 a 7 describe una primera
> instalación que **ya se hizo**.

**El panel lleva desplegado desde el 2026-09-20** y está sano. `docker ps` lo muestra como
`preoperaocc-panel`, corriendo `preoperaocc:ultima`, publicado en `127.0.0.1:3000` —solo el
bucle local, como manda `compose.yaml`—. En `/opt/preoperaocc` están el `compose.yaml`
(idéntico al del repositorio, byte a byte) y el `.env` con permisos `600`.

**El dominio es `kontrola.grupohs.co`** *(desde el 2026-11-27)*. El de antes,
`occ.licitapp-elementaling.cloud`, tiene su propio bloque en Caddy: las páginas **redirigen** (301)
a la nueva, pero `/api/*` sigue atendiendo ahí, porque el APK instalado y los flujos de n8n aún
llaman a esa dirección y un POST redirigido se pierde. Cuando los dos apunten a la nueva, ese
bloque se borra. El DNS está en
Cloudflare con la nube **gris** («DNS only»): con la naranja, Cloudflare corta a los 100 s y el
pulso del Drive tarda hasta 4 min y medio. El respaldo del Caddyfile de antes del cambio es
`/opt/licitapp/licitapp-deploy/Caddyfile.antes-de-grupohs` (y `.antes-de-redirigir`, el del paso intermedio).

> **El Caddyfile se monta como archivo suelto**: editarlo con `sed -i` o con un editor que
> reemplace el archivo cambia el inodo y el contenedor sigue viendo el viejo. Se escribe encima
> (`cat nuevo > Caddyfile`), se valida con `caddy validate` y se recarga con `caddy reload`.

### El vecino, y por qué el proxy no es lo que decía este documento

El VPS lo comparte con **LicitApp**, que son tres contenedores: `licitapp-backend-1` (Java),
`licitapp-db-1` (MySQL) y `licitapp-proxy-1`.

Ese proxy es **Caddy, y corre en un contenedor del vecino**, no instalado en el sistema. Tiene
los puertos 80 y 443. Así que:

- **No hay `/etc/caddy/` ni `systemctl reload caddy`.** La sección «Si el proxy es Caddy» de más
  abajo describe una instalación de sistema que en esta máquina no existe.
- **No hay nginx.** `grep server_name /etc/nginx/sites-enabled/` sale vacío.
- El bloque del panel ya está dentro del `Caddyfile` de LicitApp, al final, con su propio
  comentario. Caddy termina el TLS y pasa las peticiones a `preoperaocc-panel:3000`.

### La unión entre las dos redes, que no está en ningún archivo

Caddy llega al panel **por nombre de contenedor**, y eso solo funciona si comparten red. Pero el
`compose.yaml` del panel no declara ninguna: crea la suya, `preoperaocc_default`.

Lo que hay es una conexión hecha **a mano**, y está del lado del proxy:

| Contenedor | Redes |
| --- | --- |
| `preoperaocc-panel` | `preoperaocc_default` |
| `licitapp-proxy-1` | `licitapp_licitapp-net` **y** `preoperaocc_default` |

O sea, alguien corrió `docker network connect preoperaocc_default licitapp-proxy-1`. **Eso no
está en ningún compose ni en ningún script**, y es la razón de las dos advertencias que siguen.

> ### ⚠️ Nunca `docker compose down` en `/opt/preoperaocc`
>
> `down` **borra la red** `preoperaocc_default`. Al borrarla, el proxy se desengancha, y aunque
> el panel vuelva a levantarse sano, Caddy ya no sabe llegar: el sitio queda caído y
> `docker compose ps` dice **healthy**, porque el contenedor lo está. El síntoma no señala a la
> causa. **Siempre `up -d`.**
>
> Si llegara a pasar, se arregla reconectando:
> `docker network connect preoperaocc_default licitapp-proxy-1`

> ### ⚠️ No sobrescribas el `compose.yaml` del VPS sin mirar
>
> Hoy es idéntico al del repositorio, así que copiarlo es inofensivo. Si algún día dejan de
> serlo, copiarlo a ciegas puede llevarse por delante algo que solo existe en la máquina.

**Que el panel se recree con `up -d` es seguro**: entra en `preoperaocc_default`, que es su red
por defecto, y el proxy ya está ahí esperándolo.

---

## Paso 0 — Los datos de tu VPS

Antes de nada, rellena esto. Todo lo demás se copia y se pega tal cual.

```sh
# En el VPS, como root o con sudo delante de cada comando.
export PANEL_DOMINIO="panel.tudominio.com"   # el dominio que va a servir el panel
export PANEL_PUERTO="3000"                    # un puerto libre (se comprueba abajo)
export PANEL_DIR="/opt/preoperaocc"           # dónde vive en el VPS
```

Y averigua lo que falta. **Nada de esto modifica nada:**

```sh
echo "--- proxy activo ---";        systemctl is-active nginx caddy apache2 2>/dev/null
echo "--- config del proxy ---";    ls -l /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ /etc/caddy/ 2>/dev/null
echo "--- dominios servidos ---";   grep -rhE "^[[:space:]]*server_name" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null
echo "--- puertos ocupados ---";    ss -tlnp
echo "--- contenedores ---";        docker ps --format "table {{.Names}}\t{{.Ports}}"
echo "--- certificados ---";        certbot certificates 2>/dev/null | grep -E "Certificate Name|Domains"
echo "--- memoria ---";             free -h
```

Tres cosas que tienes que anotar y no olvidar:

1. **Qué archivo sirve al vecino.** Ese archivo **no se abre en todo el procedimiento.**
2. **Que `$PANEL_PUERTO` no aparezca en «puertos ocupados».** Si aparece, escoge otro.
3. **Si el certificado del vecino lo administra certbot.** Si sí, el paso 5 usa certbot y
   no toca el suyo. Si no, hay que mirarlo antes de emitir nada.

> **Si el proxy es Caddy y no nginx**, salta al final: hay una sección aparte. El resto del
> procedimiento es idéntico salvo los pasos 4 y 5.

---

## Paso 1 — La base de producción

**Riesgo para el vecino: ninguno.** No toca el VPS.

1. En el panel de Neon, crear un proyecto nuevo y copiar su cadena de conexión.
2. En la máquina de desarrollo, poner esa cadena en `.env` **temporalmente** y correr:

```sh
npm run db:migrar:servidor    # las 12 migraciones
npm run db:sembrar:servidor   # tipos de equipo y plantillas
npm run crear-admin           # la cuenta de gerencia
```

3. **Devolver el `.env` a la cadena de desarrollo.** Es el error más fácil de cometer de
   todo el despliegue y el que peor se nota: seguir trabajando contra producción sin
   saberlo.

Lo sembrado son **solo** tipos de equipo y formatos. Obras, personas y vehículos los
registra la administración desde el panel — es lo que pide RF-19.

> **Reversa:** borrar el proyecto de Neon y crear otro. Nada apunta todavía a esa base.

---

## Paso 2 — La imagen, construida aquí y transferida

**Riesgo para el vecino: ninguno.**

Se construye en la máquina de desarrollo **a propósito**: empaquetar es lo que más memoria
consume del proyecto y un VPS pequeño puede quedarse sin RAM justo ahí.

```sh
# En la máquina de desarrollo. Docker Desktop tiene que estar corriendo.
docker build -t preoperaocc:ultima .
docker save preoperaocc:ultima | gzip | ssh USUARIO@IP_DEL_VPS 'gunzip | docker load'
```

Son unos 436 MB antes de comprimir. Si la conexión se corta, se repite: no deja nada a
medias.

```sh
# En el VPS, comprobar que llegó:
docker images preoperaocc:ultima
```

> **Reversa:** `docker rmi preoperaocc:ultima` en el VPS. Nada más la referencia.

---

## Paso 3 — El contenedor arriba, sin tocar el proxy

**Riesgo para el vecino: ninguno.** El contenedor escucha **solo en el bucle local**, así
que hasta el paso 4 no le llega tráfico de fuera.

```sh
# En el VPS
mkdir -p "$PANEL_DIR" && cd "$PANEL_DIR"
```

Copia `compose.yaml` del repositorio a esa carpeta (con `scp`, o pegándolo con un editor).

Crea el `.env` **junto a él**, con las seis variables:

```sh
cat > "$PANEL_DIR/.env" <<'FIN'
DATABASE_URL=...la cadena de la base de PRODUCCIÓN...
SECRETO_TOKENS=...el secreto nuevo, no el de desarrollo...
R2_CUENTA_ID=...
R2_BUCKET=...
R2_LLAVE_ID=...
R2_LLAVE_SECRETA=...
TOKEN_INTEGRACION_WHATSAPP=...el hash de un token nuevo, no el de desarrollo (puede ir vacío)...
TOKEN_INTEGRACION_DRIVE=...el hash del token del Drive, también nuevo (puede ir vacío)...
DRIVE_LECTURA_ACTIVA=0
SHAREPOINT_LECTURA_ACTIVA=0
PUERTO_PANEL=3000
FIN

chmod 600 "$PANEL_DIR/.env"
```

`chmod 600` no es adorno: ahí están las credenciales de la base y del almacén de
evidencia.

```sh
cd "$PANEL_DIR" && docker compose up -d
docker compose ps                       # debe decir "healthy" en menos de un minuto
curl -I "http://127.0.0.1:$PANEL_PUERTO/panel"   # debe responder 200
```

Si falta alguna variable, compose **se niega a arrancar** y dice cuál. Es a propósito.
La excepción es `TOKEN_INTEGRACION_WHATSAPP` (spec 021): vacía, el panel arranca igual y la
integración de WhatsApp queda cerrada. El token y su hash salen de
`npx tsx scripts/token-integracion.ts`; **el token va en n8n y el hash en este `.env`**. Use uno
distinto al de desarrollo, y para rotarlo emita otro y cambie los dos.

> **Reversa:** `cd "$PANEL_DIR" && docker compose down`. El vecino ni se enteró.

---

## Paso 4 — El proxy · **el único paso con riesgo**

Aquí es donde se puede tumbar al vecino. Por eso va en este orden exacto.

### 4.1 — Escribir el bloque, en un archivo APARTE

**No se abre el archivo del vecino.** Si esto sale mal, se deshace borrando un archivo.

```sh
cat > "/etc/nginx/sites-available/$PANEL_DOMINIO" <<FIN
server {
    listen 80;
    listen [::]:80;
    server_name $PANEL_DOMINIO;

    # Las firmas y las fotos de los preoperacionales suben por aquí. El valor por
    # defecto de nginx es 1 MB y las cortaría: el operador vería "subido" y la
    # evidencia no llegaría. 55 MB y no 25 desde la spec 052: n8n sube copias del
    # Drive de hasta 50 MB. (Hoy el proxy es Caddy, sin tope: ver «La integración del Drive».)
    client_max_body_size 55m;

    location / {
        proxy_pass http://127.0.0.1:$PANEL_PUERTO;
        proxy_http_version 1.1;

        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;

        # 330 s y no 120 desde la spec 052: el pulso del Drive lee hasta unos 4 minutos y medio.
        proxy_read_timeout 330s;
    }
}
FIN

ln -s "/etc/nginx/sites-available/$PANEL_DOMINIO" "/etc/nginx/sites-enabled/$PANEL_DOMINIO"
```

### 4.2 — Validar SIN aplicar

```sh
nginx -t
```

**Si falla, para aquí y deshaz:**

```sh
rm -f "/etc/nginx/sites-enabled/$PANEL_DOMINIO"
# nginx sigue sirviendo con la configuración vieja. El vecino nunca se enteró.
```

### 4.3 — Recargar, **nunca reiniciar**

```sh
systemctl reload nginx
```

`reload` levanta procesos nuevos con la configuración nueva y deja morir a los viejos
cuando terminan lo que están sirviendo: ninguna petición en vuelo se corta. `restart` sí
cortaría.

### 4.4 — Comprobar **el vecino primero**

```sh
curl -I https://EL_DOMINIO_DEL_VECINO      # ESTE va primero
curl -I "http://$PANEL_DOMINIO"            # y después el nuestro
```

**Si el vecino no responde:**

```sh
rm -f "/etc/nginx/sites-enabled/$PANEL_DOMINIO"
systemctl reload nginx
curl -I https://EL_DOMINIO_DEL_VECINO      # tiene que volver
```

Y no se sigue hasta entender qué pasó.

---

## Paso 5 — El certificado

**Solo para el dominio nuevo.** Tocar el certificado del vecino es tocar al vecino.

```sh
certbot --nginx -d "$PANEL_DOMINIO"
```

Cuando pregunte por la redirección de http a https, **responde que sí**: eso cumple RF-3.

```sh
# El vecino, otra vez primero
curl -I https://EL_DOMINIO_DEL_VECINO
curl -I "https://$PANEL_DOMINIO"           # 200
curl -I "http://$PANEL_DOMINIO"            # 301 hacia https

# Y que la renovación esté programada DE VERDAD, no supuesta
systemctl list-timers | grep -i certbot
certbot renew --dry-run
```

> **Reversa:** `certbot delete --cert-name "$PANEL_DOMINIO"`, y quitar del archivo del
> dominio las líneas que certbot añadió (o borrar el archivo entero y volver al paso 4.1).
> El certificado del vecino no se toca en ningún momento.

---

## Paso 6 — Sobrevivir a un reinicio

```sh
reboot
```

Cuando vuelva, **sin tocar nada**:

```sh
curl -I https://EL_DOMINIO_DEL_VECINO      # el vecino volvió
curl -I "https://$PANEL_DOMINIO"           # el panel volvió
docker compose -f "$PANEL_DIR/compose.yaml" ps   # healthy
```

El contenedor lleva `restart: unless-stopped`, así que se levanta solo. Y no guarda nada
dentro: la base está en Neon y las imágenes en R2.

---

## Paso 7 — Entrar y comprobar de punta a punta

1. Abrir `https://$PANEL_DOMINIO/panel` y entrar con la cuenta de `crear-admin`.
2. El panel está **vacío**: sin obras, sin personas, sin vehículos.
3. Registrar una obra, una persona y un vehículo reales.
4. Emitir un código de activación.

Eso cierra el panel web. Lo que sigue —compilar el APK y activar un teléfono— está en el
bloque D de `specs/014-despliegue-a-produccion/tareas.md` y necesita el dominio decidido.

---

## Si el proxy es Caddy

Los pasos 4 y 5 se sustituyen por esto; Caddy emite y renueva el certificado solo.

```sh
# Un archivo aparte, y el del vecino no se abre
cat > "/etc/caddy/conf.d/$PANEL_DOMINIO.caddy" <<FIN
$PANEL_DOMINIO {
    request_body {
        max_size 25MB
    }
    reverse_proxy 127.0.0.1:$PANEL_PUERTO
}
FIN
```

Si el `Caddyfile` principal no incluye `conf.d`, hay que añadir `import conf.d/*.caddy`
**una sola vez** — y eso sí toca su archivo, así que hazlo con una copia guardada antes:
`cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.respaldo`.

```sh
caddy validate --config /etc/caddy/Caddyfile     # validar SIN aplicar
systemctl reload caddy                            # recargar, no reiniciar
curl -I https://EL_DOMINIO_DEL_VECINO             # el vecino, primero
curl -I "https://$PANEL_DOMINIO"
```

> **Reversa:** borrar el archivo nuevo, restaurar `Caddyfile.respaldo` si se tocó, y
> `systemctl reload caddy`.

---

## Actualizar el panel · paso a paso *(reescrito el 2026-09-23)*

Con OCC ya usándolo, se acepta un corte breve **fuera del horario de obra** (RF-11). Los
operadores no se enteran: el celular trabaja sin señal y su cola reintenta sola. Quien sí puede
perder algo es un residente llenando una bitácora en ese momento — cada sección guarda por su
cuenta, así que sería lo que no haya guardado.

**Se trabaja en dos ventanas**, y confundirlas es el error más fácil:

- **Ventana A — el VPS**, conectado por ssh.
- **Ventana B — la máquina de desarrollo**, en la raíz del repositorio, con Docker Desktop
  abierto.

### 1 · Comprobar que se entra al VPS *(ventana B)*

```sh
ssh -i ~/.ssh/preoperaocc_vps root@179.199.132.56 "echo funciona"
```

**Se entra con llave y sin contraseña.** El 2026-09-23 se comprobó que `~/.ssh/preoperaocc_vps`
(la pública dice `preoperaocc-despliegue`) abre la sesión como `root` en `179.199.132.56`, que
es la IP a la que resuelven tanto `licitapp-elementaling.cloud` como el subdominio del panel.

Consecuencia práctica, y es la que ahorra el enredo: **lo de las dos ventanas es opcional**.
Todo lo que abajo va *(ventana A)* se puede lanzar desde la máquina de desarrollo poniéndole
delante `ssh -i ~/.ssh/preoperaocc_vps root@179.199.132.56`. El 2026-09-22 se perdió un intento
entero mezclando las ventanas y dejando los huecos `USUARIO@IP` sin rellenar; por eso aquí ya
no quedan huecos.

Si algún día esto falla, el paso 5 no se puede hacer como está escrito: significaría que al VPS
se entra por otro camino (la consola web de Hostinger, por ejemplo) y hay que buscar otra forma
de mover la imagen.

### 2 · Aplicar las migraciones pendientes *(ventana B)*

```sh
npx tsx --env-file=.env scripts/migrar-produccion.ts
```

> ### ⚠️ `npm run db:migrar:servidor` **no** migra producción
>
> En el mismo servidor de Neon hay **dos bases**, y la diferencia está solo en el nombre:
>
> | Quién | Base |
> | --- | --- |
> | El `.env` de desarrollo | `neondb` |
> | El contenedor del VPS (`/opt/preoperaocc/.env`) | **`preoperaocc`** |
>
> Host, usuario y contraseña son los mismos, así que `db:migrar:servidor` **conecta sin
> problema, migra la de desarrollo y dice «Listo»**. Producción queda intacta y nada avisa.
> Eso fue exactamente lo que pasó el 2026-09-23. Por eso el comando de arriba es
> `scripts/migrar-produccion.ts`, que reescribe el nombre de la base en memoria.

**Este paso no se salta nunca, aunque «no haya migraciones nuevas».** Si no hay nada pendiente
el script no hace nada; si lo hay y no se corre, el despliegue sale *healthy* y el panel queda
roto para todo el mundo —entra y falla en cada pantalla— hasta que alguien lee los registros.
Pasó el 2026-09-23, con `obras.almacen_activo`.

Va **antes** de encender a propósito: las migraciones de este proyecto son `ADD COLUMN`
aditivos, así que la imagen vieja sigue funcionando con las columnas nuevas puestas. Aplicarlas
primero significa que nunca hay un minuto con el código nuevo y la base vieja.

**Si la versión trae catálogo nuevo** —un tipo de equipo o un formato de preoperacional—,
siémbralo aquí mismo, después de migrar:

```sh
npm run db:sembrar:produccion
```

Los tipos de equipo y los formatos son **filas**, no columnas: ninguna migración los trae, y
`db:sembrar:servidor` tiene la misma trampa que `db:migrar:servidor` —siembra `neondb`—. Si se
olvida, el panel no se rompe: el selector de tipo sencillamente no muestra los nuevos. Es
idempotente, así que ante la duda se corre. Lo introdujo la spec 019.

### 3 · La red de seguridad *(ventana A)*

```sh
docker tag preoperaocc:ultima preoperaocc:anterior && docker images preoperaocc
```

**Tienen que salir dos líneas**, `ultima` y `anterior`. Si sale una sola, parar.

Esto no es opcional: **normalmente no existe ninguna imagen de reserva**. Sin este paso, un
despliegue que salga mal no tiene vuelta atrás.

### 4 · Construir *(ventana B)*

```sh
docker build -t preoperaocc:ultima .
```

Se construye aquí **a propósito**: empaquetar es lo que más memoria consume del proyecto y el
VPS podría quedarse sin RAM justo ahí.

### 5 · Transferir *(ventana B)*

```sh
docker save preoperaocc:ultima | gzip | ssh -i ~/.ssh/preoperaocc_vps root@179.199.132.56 "gunzip | docker load"
```

Unos 436 MB antes de comprimir. Si la conexión se corta, se repite: no deja nada a medias.
Termina diciendo `Loaded image: preoperaocc:ultima`.

### 6 · Encender *(ventana A)*

```sh
cd /opt/preoperaocc && docker compose up -d && docker compose ps
```

Debe decir **healthy** en menos de un minuto. **`up -d`, nunca `down`** — ver la advertencia de
la sección «Cómo está montado de verdad».

### 7 · Comprobar, y en este orden *(ventana A)*

```sh
curl -I https://licitapp-elementaling.cloud          # EL VECINO VA PRIMERO
curl -I https://occ.licitapp-elementaling.cloud      # y después el panel
```

Los dos, `200`. Y por último, abrir en el navegador
`https://occ.licitapp-elementaling.cloud/panel` y mirar que lo que se acaba de desplegar esté
ahí de verdad: una pantalla, un texto o un botón que antes no existiera.

### Volver atrás *(ventana A)*

```sh
docker tag preoperaocc:anterior preoperaocc:ultima && cd /opt/preoperaocc && docker compose up -d
```

### Qué NO hace falta

- **Migraciones**, salvo que el cambio traiga una nueva — pero **compruébalo, no lo supongas**.
  El 2026-09-23 este documento afirmaba que las 15 primeras (`0000` a `0014`) estaban aplicadas
  desde el 2026-09-22, y era falso: al desplegar, el panel dejaba entrar y luego respondía
  *«Algo falló en el servidor»* en cada pantalla, porque `obras.almacen_activo` no existía en
  Neon. El error no se ve al desplegar —el contenedor arranca *healthy*—, solo al iniciar
  sesión.

  Antes de dar por terminada una actualización, corre `npm run db:migrar:servidor` desde la
  máquina de desarrollo. Si no hay nada pendiente no hace nada, así que **no cuesta nada
  correrlo de más y cuesta un sitio caído no correrlo**. Las migraciones de este proyecto son
  `ADD COLUMN` aditivos: no borran datos y tampoco rompen la imagen anterior, de modo que se
  pueden aplicar **antes** de encender la imagen nueva.
- **APK nuevo**, salvo que el cambio toque `src/app/(operador)/`, `src/db/local/`,
  `src/features/sync/`, `src/features/checklists/` o `src/app/api/movil/`. Un cambio que solo
  toca el panel y el servidor no obliga a repartir la app otra vez.
- **Tocar el proxy.** Caddy ya tiene su ruta al panel; una actualización no la altera. Ese era
  el único paso con riesgo para el vecino, y actualizar se lo salta entero.

---

## La integración del Drive *(spec 052, revisado el 2026-11-23)*

n8n le entrega a Kontrola el inventario y las copias de una carpeta de Google Drive, y cada 5 minutos
le pide que lea lo pendiente. Cómo se conecta la cuenta de Google y la carpeta está en
**`docs/integracion-drive.md`**; aquí va solo lo del servidor.

**Las dos variables**, en el `.env` de `/opt/preoperaocc`:

- `TOKEN_INTEGRACION_DRIVE`: el **hash** que imprime `npx tsx scripts/token-integracion.ts drive`. El
  token va en n8n. Uno nuevo para producción, distinto del de desarrollo y del de WhatsApp. Vacía, la
  integración no entra (401), y el panel arranca igual.
- `DRIVE_LECTURA_ACTIVA`: el freno del gasto. Solo con `1` se leen con IA los PDF y las imágenes, a
  unos **0,0085 USD por página** (medido en la T10). Con `0`, los Word, los Excel y el texto se leen
  igual y lo demás espera en «pendiente» hasta que se abra. **Se abre después de que Diego vea el
  estimado de la primera carga**, no antes. Necesita también `ANTHROPIC_API_KEY`.

Las dos llegan al contenedor por `compose.yaml`, que las declara desde la spec 052. **El `compose.yaml`
del VPS hay que actualizarlo**, pero no a ciegas (ver la advertencia de arriba): primero
`diff` contra el del repositorio, y si la única diferencia son estas dos líneas, se copia. Después,
`docker compose up -d` (**nunca `down`**).

**El proxy no necesita cambios.** El bloque del panel en el `Caddyfile` del vecino es solo
`encode` + `reverse_proxy` (comprobado el 2026-11-23, solo lectura), y Caddy no pone por defecto ni tope
al tamaño del cuerpo ni límite de tiempo a la respuesta. Así que pasan las copias de hasta 50 MB y el
pulso que dura unos 4 minutos y medio. Los 120 s y los 25 MB que se temían en la T11 eran del bloque de
nginx de este documento, que en esta máquina no existe. **Si algún día el proxy pasa a nginx**, el
bloque del paso 4.1 ya trae 55 MB y 330 s.

**Comprobar sin credenciales:**

```sh
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://occ.licitapp-elementaling.cloud/api/integraciones/drive/pulso \
  -H 'Authorization: Bearer inventado'      # debe dar 401, nunca 500 ni 404
```

Un 404 es una imagen vieja, sin las rutas del Drive. Un 500, casi siempre la migración `0051` sin
aplicar en `preoperaocc`.

---

## SharePoint y el borrado del Drive *(spec 059, cambio D12 del 2026-12-09)*

La spec 059 cambia el Drive por SharePoint y **borra lo que se copió del Drive**. Es el único despliegue de este
proyecto que borra datos, por la excepción del principio 4 de `docs/constitucion.md`, y por eso va en este orden y
con estas paradas. Cómo se crea la aplicación de Microsoft 365 y cómo se importa el flujo está en
**`docs/integracion-drive.md`**; aquí va lo del servidor.

**1 · Migraciones, antes de encender.** El paso 2 de «Actualizar el panel», con el script de producción, nunca con
`db:migrar:servidor`:

```sh
npx tsx --env-file=.env scripts/migrar-produccion.ts
```

Tienen que quedar aplicadas, en este orden, la **0053** (spec 056), la **0054** (los orígenes de carpeta) y la
**0055** (quita las dos columnas del reemplazo). El script las aplica en orden y no repite las que ya estén. La 0055
es un `DROP COLUMN`, no un `ADD COLUMN` como las demás. Aun así no rompe la imagen que corre hoy, porque esa imagen
es anterior a la 0054 y nunca usó esas columnas. **Comprobación:** pedir `/api/panel/resumen` con una cookie
inventada da 401, nunca 500.

**2 · `compose.yaml`, con `diff` antes.** El del repositorio declara `SHAREPOINT_LECTURA_ACTIVA`. Sin esa línea,
poner `1` en el `.env` del VPS no abre nada y el freno queda puesto sin error a la vista:

```sh
scp -i ~/.ssh/preoperaocc_vps compose.yaml root@179.199.132.56:/tmp/compose.nuevo.yaml
ssh -i ~/.ssh/preoperaocc_vps root@179.199.132.56 "diff /opt/preoperaocc/compose.yaml /tmp/compose.nuevo.yaml"
```

Si la única diferencia es el bloque de `SHAREPOINT_LECTURA_ACTIVA` (y, si faltaban, los de las specs anteriores), se
copia encima. Cualquier otra diferencia se mira antes, con calma (ver la advertencia de arriba). En el `.env` de
`/opt/preoperaocc` se agrega `SHAREPOINT_LECTURA_ACTIVA=0`: el freno arranca puesto, y **se abre cuando Diego decida
el gasto de la primera carga**.

**3 · La imagen nueva.** Los pasos 3 a 7 de «Actualizar el panel»: red de seguridad, construir, transferir,
`docker compose up -d` (**nunca `down`**) y comprobar. Desde aquí, el panel ya no muestra nada del Drive aunque
siga en la base, porque lo esconde `seMuestraElOrigen`.

**4 · Borrar lo copiado del Drive.** Primero **solo contar**, desde la máquina de desarrollo:

```sh
npx tsx --env-file=.env scripts/borrar-el-drive.ts --produccion
```

Imprime cuántas carpetas, archivos, versiones, fragmentos y copias (con sus MB) se borran y cuántas se quedan
—solo lo que salió adjunto en un correo—, y el **número de control**. **Se para aquí:** la cuenta se le muestra a
Diego, y **solo cuando él confirma ese número en el chat** se borra:

```sh
npx tsx --env-file=.env scripts/borrar-el-drive.ts --produccion --borrar --confirmo=<número de control>
```

Si el número no coincide con la cuenta que hace en ese momento, no borra nada. Primero borra las copias en R2 y
después las filas en una sola sentencia. Si se corta, se vuelve a correr: cuenta lo que falte y termina. **No se
guarda respaldo**, por decisión de Diego del 2026-12-09; los originales siguen en el Drive del consorcio. Después se
corre otra vez sin `--borrar`: debe contar 0 en todo lo que se borra.

**5 · Limpiar n8n.** En el n8n del VPS (`/opt/occ-whatsapp`) se borran el flujo **«Kontrola - Drive de la obra»**,
ya apagado desde el 2026-12-09, y la credencial **«Google — Drive de la obra»**. Después, en el Drive del consorcio, se
deja de compartir la carpeta con la cuenta de servicio. **La credencial «Kontrola — Drive de la obra» no se borra**:
es el token de Kontrola, y la usa el flujo de SharePoint.

**6 · SharePoint.** Se importa `docs/n8n/sharepoint-de-la-obra.json` y se sigue `docs/integracion-drive.md`
desde el paso 1: la aplicación de Microsoft 365, la credencial y la prueba a mano. En **Ajustes** va solo el sitio de
Magdalena, `https://grupohs.sharepoint.com/sites/MAG787`: entran sus 7 bibliotecas, cada una como subcarpeta
(cambio D13). Cuando el sitio aparece en Kontrola como carpeta («MAG787»), la gerencia lo conecta desde la obra, en
**SharePoint → Conectar carpeta de SharePoint**. La primera carga, unos 6.000 archivos, tarda unos cuatro días. Entre el paso 4 y este, Magdalena se ve sin documentos (caso límite aceptado en la spec): conviene
hacerlo el mismo día.

**7 · Comprobar con una sesión.** Entrar al panel, abrir la obra de Magdalena → **SharePoint** y ver sus documentos;
preguntarle al asistente por uno de ellos; y abrir una respuesta de correo para ver «Adjuntar de SharePoint».

---

## La integración del correo *(spec 053, desplegada el 2026-11-26)*

n8n lee el Gmail de la obra, se lo entrega a Kontrola y envía lo que alguien aprobó en el panel. Cómo se
autoriza el Gmail está en **`docs/integracion-correo.md`**; aquí va solo lo del servidor y lo que costó.

**Las dos variables**, en el `.env` de `/opt/preoperaocc` (respaldo del anterior en `.env.antes_053_2026-11-26`):

- `TOKEN_INTEGRACION_CORREO`: el hash que imprime `npx tsx scripts/token-integracion.ts correo`. El token
  solo existe dentro de la credencial «Kontrola — Correo de la obra» del n8n del VPS.
- `CORREO_REDACCION_ACTIVA`: el freno de la IA del correo. Con `0` entran los correos sin gastar y quedan
  «Esperando redacción». Con `1` se clasifican y se redactan, a unos 0,06 USD por correo que se responde.

`compose.yaml` las declara desde la 053 (respaldo del anterior en `compose.yaml.antes_053_2026-11-26`).

**El n8n del VPS no está expuesto:** escucha solo en `127.0.0.1:5678`. Para autorizar el Gmail desde el
navegador se abre un túnel desde la máquina de desarrollo y se entra por `http://localhost:5678`. Antes hay
que parar el n8n local, que usa el mismo puerto:

```sh
docker stop n8n-evolutionapi-n8n-1
ssh -i ~/.ssh/preoperaocc_vps -N -L 5678:127.0.0.1:5678 root@179.199.132.56
```

Así la dirección de retorno de OAuth es la misma del n8n local (`http://localhost:5678/rest/oauth2-credential/callback`),
y el cliente OAuth de Google sirve para los dos.

**La app de Google sigue «en prueba»**, con `consorciomagdalena787@gmail.com` como usuario de prueba. Por
eso **la autorización vence a los 7 días**. «Publicar app» está apagado hasta completar la marca, y casi
seguro falta una página principal y una política de privacidad públicas. Mientras tanto, cada semana hay que
volver a pulsar «Sign in with Google» en la credencial, por el túnel.

**El flujo se enciende** con `n8n publish:workflow --id=KontrolaCorreo053` dentro del contenedor, y
`docker compose restart n8n` en `/opt/occ-whatsapp`. El reinicio corta el WhatsApp unos segundos. Respaldo de
los flujos de antes: `/opt/occ-whatsapp/respaldos/todos_antes_053_2026-11-26.json`.

**El `Dockerfile` sube el tope de memoria de Node a 6 GB para empaquetar.** Desde la 053, `expo export`
moría con «JavaScript heap out of memory» con el tope por defecto. Y la construcción necesita disco libre:
el 2026-11-26 llenó el disco C: y colgó Docker. Si eso pasa, se reinicia Docker Desktop y se corre
`docker builder prune -f`.

**Comprobar sin credenciales:**

```sh
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://occ.licitapp-elementaling.cloud/api/integraciones/correo/pulso \
  -H 'Authorization: Bearer inventado'      # debe dar 401, nunca 500 ni 404
```

---

## Dónde queda respaldada la evidencia

Un preoperacional firmado vive en tres sitios, y conviene saber qué protege cada uno:

| Pieza | Dónde | Quién la respalda |
| --- | --- | --- |
| El acta, las respuestas, el veredicto | Neon | Neon, con sus respaldos propios |
| La firma y las fotos | Cloudflare R2 | R2, y no se borran nunca desde la app |
| Una copia de todo | El teléfono que lo creó | Nadie: lo que sube se marca sincronizado, **no se borra** |

El contenedor **no guarda nada**: se puede destruir y recrear sin perder un solo registro.

> Esto se comprueba una vez, con el primer preoperacional real que llegue (RF-28), y se
> anota aquí cuál fue.
