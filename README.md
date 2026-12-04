# Grupo de Ahorro

App para llevar el ahorro semanal, préstamos (Caja Chica y Caja Grande), multas y el cierre del año.
Funciona **sin internet** y se instala en el celular como una app normal (PWA).

## Usar en su computadora

Este proyecto usa **pnpm** (no npm). No hace falta instalarlo aparte: Node ya trae `corepack`.

```bash
corepack pnpm install     # la primera vez
corepack pnpm dev         # abrir en http://localhost:5173
corepack pnpm build       # generar la versión final (carpeta dist/)
corepack pnpm preview     # probar la versión final (con modo sin internet)
corepack pnpm iconos      # regenerar los íconos PNG si cambia public/icon.svg
```

## Publicar en Vercel (gratis)

1. Subir esta carpeta a un repositorio de GitHub.
2. En vercel.com → *Add New → Project* → elegir el repositorio → *Deploy*.
   `vercel.json` ya trae todo configurado (pnpm, rutas y caché de la app).
3. Cada vez que se suba un cambio a GitHub, Vercel publica la nueva versión sola,
   y los celulares se actualizan solos la próxima vez que abran la app con internet.

4. **Autorizar la dirección en la nube** (una sola vez por dirección). Dexie Cloud solo acepta las
   direcciones que se le indican. Desde esta carpeta (`app`, donde está `dexie-cloud.key`; ese archivo es
   secreto: no se sube a GitHub ni se comparte):

   ```bash
   corepack pnpm dlx dexie-cloud whitelist https://<su-app>.vercel.app
   ```

   Si la app se publica con otra dirección (o se prueba en otra), se repite con esa dirección.

## Sincronización entre aparatos

Los registros del grupo se comparten entre todos los celulares y computadoras con **Dexie Cloud**.
Hay **una sola cuenta de nube para todo el grupo** (un correo); los usuarios con PIN siguen siendo los de
Ajustes → Usuarios, y como también se sincronizan, un usuario creado en un aparato entra en los demás.

- **Conectar un aparato (una sola vez, con internet):** al abrir la app aparece **“Conectar este aparato”**.
  Escriba el correo del grupo, le llega un código por correo, escríbalo, y la app baja los datos
  (“Bajando los datos del grupo…”). Después ya pide el nombre y el PIN como siempre.
- **Sin internet funciona igual.** Todo lo que se registra queda en el aparato y **sube solo** cuando vuelve
  la conexión; lo de los demás aparatos también baja solo. Solo la primera vez hace falta internet.
- **Indicador:** abajo del menú (y arriba en el celular) se ve **Sincronizado** (con “hace N min”),
  **Sincronizando…**, **Sin internet · se guardará y subirá solo** o **No se pudo sincronizar** (con *Reintentar*).
  Si la cuenta de la nube venciera, avisa que los datos siguen en el aparato pero ya no se comparten.
- **Cerrar el día sin sincronizar:** si el aparato no está al día, la app avisa antes de cerrar, porque otro cobrador
  podría tener llegadas que aquí aún no se ven (esas multas por falta se corrigen solas al sincronizar).
- **Tarjeta “Revisar”** (Inicio, solo administrador): cuando dos aparatos registran lo mismo sin internet
  (una llegada o un pago de préstamo cobrado dos veces, una multa pagada de más) la app arregla sola lo seguro y
  deja aquí lo que necesita decisión, con botones para juntar o devolver lo cobrado de más. Todo queda en el historial.
- **Si falta alguien:** el administrador puede crear un usuario **suplente** (Ajustes → Usuarios, rol cobrador)
  para que esa persona cobre desde su propio aparato; al sincronizar, el usuario aparece en todos.
- **Cargar un respaldo** reemplaza los datos de **todos** los aparatos: pide escribir REEMPLAZAR y es solo del administrador.
- **Desconectar un aparato** (Ajustes → Respaldo y celular): borra los datos de ese aparato (siguen en la nube);
  si tenía cambios sin subir, se pierden. Para usarlo otra vez hay que conectarlo de nuevo.

## Instalar en el celular

- **Android (Chrome):** abrir el link → botón *Instalar* (o menú ⋮ → *Instalar app*).
- **iPhone (Safari):** abrir el link → *Compartir* → *Agregar a inicio*.

Después de instalarla, ábrala siempre desde el ícono **Ahorro**: así funciona sin internet
y el teléfono no borra los datos.

## Cómo se usa

- **Acceso**: la primera vez se crea el **administrador** (nombre + PIN de 4 a 6 números). Después, cada
  persona elige su nombre y escribe su PIN (o usa **huella / Face ID**, que se activa en *Mi cuenta*).
  La sesión se cierra sola tras 30 minutos sin uso. El acceso con PIN no necesita internet.
- **Roles**: el **cobrador** ve el inicio, registra llegadas y cobros, **da préstamos**, cobra intereses y abonos,
  inscribe ahorradores y consulta los reportes (solo ve su propio historial y lo que él cobró). **No puede borrar nada**;
  si corrige una llegada del día queda anotado. El **administrador** además borra/corrige, cierra el día, ve el historial
  de todos y lo que cobró cada cobrador, y maneja Ajustes y Usuarios. En su Inicio ve las correcciones de los cobradores.
- **Caja Chica y Caja Grande**: cada una es su propia sección (Préstamos → Caja Chica / Caja Grande) con sus cifras,
  sus préstamos y su **historial** (cada préstamo, pago y borrado con fecha, hora y quién lo registró), en PDF y Excel.
- **Calendario** (menú Consultas → Calendario; en el celular desde Inicio o *Mi cuenta*): las reuniones del ciclo por mes;
  cada viernes es un cuadro (lleno = hecha, maíz = hoy, punteado = por venir, tachado = cancelada, rombo = feriado o movida).
  Al tocarlo se ve el detalle y se abre el cobro de ese día. Todos lo ven; solo el administrador cambia días o cancela.
- **Expediente**: en la libreta de cada integrante, la pestaña *Historial* muestra todo lo que se hizo con esa persona.
- **Huella o rostro**: después de entrar con PIN la app ofrece vincularla (una vez); también en Ajustes → Respaldo y celular
  o en *Mi cuenta*. Luego, en la pantalla de entrada, **“Entrar con huella o rostro”** reconoce a la persona sin elegir nombre.
  Solo funciona en **https** (publicada en Vercel) o en **localhost**; abierta por `http://192.168…` (con `--host`) el navegador no lo permite.
- **Constancia**: cada préstamo, pago, llegada, multa, salida e inscripción guarda **quién lo registró**, y el
  historial muestra “Hecho por …” (se puede filtrar por usuario y exportar).
- **Diseño**: estilo “Telar del grupo” (ver `DESIGN.md` y `PRODUCT.md`).
- **Inicio**: indicadores del grupo (ahorro del ciclo, disponible en caja, por cobrar, ganancia, asistencia,
  atrasados, multas), ahorro por reunión, pendientes y actividad reciente.
- **Cobro del día**: escribir el número de libreta → Enter → ahorro → Enter. En la misma pantalla se cobran
  multas pendientes, intereses y abonos de préstamos.
- **Respaldo**: Ajustes → *Descargar respaldo*, cada semana. Aunque los datos se comparten por la nube, el respaldo es su copia propia.
- **Caja**: Reportes → Caja muestra, día por día, lo que entró, lo que salió y lo disponible para prestar. Ahí se registran las salidas de dinero (gastos, devolución de ahorro). Al dar un préstamo se ve el disponible de esa fecha.
- **Reportes (PDF y Excel)**: listado de la semana, reporte por mes o del ciclo (lo que entró, lo acumulado y a quién pertenece cada cosa), cierre y reparto, historial de todo lo que se hizo, estado de cuenta de cada libreta, lista de ahorradores, préstamos y calendario.
- **Validaciones**: no deja guardar datos incompletos o imposibles (montos negativos, abonos mayores a la deuda, préstamos fuera del máximo, nombres incompletos, teléfonos mal escritos, fechas fuera de orden) y pide confirmación en situaciones raras (persona retirada, fuera de horario, reunión futura).

## Reglas del grupo que aplica la app

- Ahorro semanal Q30–Q200 · reunión los viernes, cobro de 2:00 a 4:00 pm (desde las 3:01 es tarde).
- Multa semanal Q5 para todos los que llegan (Q4 caja chica + Q1 rifa) · llegar tarde +Q2.
- Quien falta debe Q5 + Q2 por esa semana (se anotan al cerrar el día). Cuando regresa, la app le
  pregunta si paga la multa de esa semana y si se pone al día con el ahorro de esa semana.
- Otras multas, solo si aplican: no ahorrar Q3 · sin libreta Q5 · pérdida de libreta Q50.
- Préstamos: interés 5 % mensual sobre lo que se debe (Q1,000 → Q50 al mes), plazo 3 meses,
  interés doble si se atrasa, reestructuración (el último interés va a caja chica).
- Cierre:
  - Entre todos: intereses de caja chica + multa semanal + las otras multas.
  - Los Q2 de llegar tarde y de faltar son la ganancia: se reparten solo entre quienes
    prestaron de caja chica.
  - Los intereses de caja grande se devuelven a quien los pagó; quien se retira recibe solo su ahorro.
  - A lo que se entrega se le descuenta lo que la persona deba.

## Tecnologías

React + TypeScript + Vite + Tailwind · Dexie (IndexedDB) para guardar en el aparato y Dexie Cloud para sincronizar ·
vite-plugin-pwa (sin internet + instalable) · WebAuthn (huella/rostro) · SheetJS (Excel).
