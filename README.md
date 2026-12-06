# CineTown

## Guía de arranque con Docker Compose

Docker con el plugin Compose construye y ejecuta PostgreSQL, la API de Spring Boot y el frontend de Angular. En Windows, inicia Docker Desktop con el motor de contenedores Linux. Ejecuta los comandos desde la carpeta que contiene `compose.yaml`.

### 1. Preparar el archivo de entorno

En la primera instalación, copia la plantilla a `.env`. En PowerShell se utiliza este comando.

```powershell
Copy-Item .env_example .env
```

En Linux o macOS se utiliza `cp`.

```bash
cp .env_example .env
```

Edita la copia y sustituye los valores de ejemplo de **`DB_PASSWORD`** y **`JWT_SECRET`**. Son las dos únicas variables obligatorias para arrancar con Compose. Para generar una clave JWT de 32 bytes en Base64, ejecuta `openssl rand -base64 32` o el siguiente bloque en PowerShell. Copia el resultado a `JWT_SECRET`.

```powershell
$clave = New-Object byte[] 32
$generador = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$generador.GetBytes($clave)
[Convert]::ToBase64String($clave)
$generador.Dispose()
```

| Variable | ¿Obligatoria? | Uso y valor si se omite |
| --- | --- | --- |
| `DB_PASSWORD` | Sí | Contraseña con la que se inicializa el usuario de PostgreSQL y que usa la API para conectarse. |
| `JWT_SECRET` | Sí | Clave para firmar y verificar los tokens de sesión. Debe estar codificada en Base64 y contener al menos 32 bytes al decodificarla. |
| `POSTGRES_DB` | No | Nombre de la base de datos. Compose usa `cinetown`. |
| `DB_USER` | No | Usuario compartido por PostgreSQL y la API. Compose usa `cinetown` y la plantilla propone `postgres`. |
| `DB_SCHEMA` | No | Esquema que consulta la API. Los scripts incluidos crean `cine`, el valor por defecto. |
| `DB_PORT` | No | Puerto de PostgreSQL en el equipo. La plantilla usa `5433` y Compose usa `5432` si se omite. La API se conecta internamente a `db:5432`. |
| `BACKEND_PORT` / `FRONTEND_PORT` | No | Puertos publicados para la API y la web. Por defecto, `8081` y `4000`, respectivamente. |
| `API_URL` | No | Dirección de la API que utiliza el navegador. Por defecto, `http://localhost:8081`. Ajústala si cambias la dirección o el puerto de la API. |
| `CORS_ALLOWED_ORIGIN` | No | Origen de la web que la API acepta. Por defecto, `http://localhost:4000`. Debe coincidir con el protocolo, el host y el puerto desde los que abres Angular. |
| `MAIL_HOST` / `MAIL_PORT` | No | Servidor SMTP y puerto para las confirmaciones. El puerto por defecto es `587`, con STARTTLS. |
| `MAIL_USERNAME` / `MAIL_PASSWORD` / `MAIL_FROM` | No | Usuario y contraseña SMTP y dirección remitente autorizada por el proveedor. |
| `TMDB_API_TOKEN` / `TMDB_API_KEY` | No | Credenciales alternativas para buscar carteles en The Movie Database (TMDB). Si están las dos, tiene prioridad el token de lectura. |

### 2. Iniciar y comprobar los servicios

```bash
docker compose up -d --build
docker compose ps
```

Con los valores de la plantilla, abre [CineTown](http://localhost:4000). La API escucha en `http://localhost:8081` y PostgreSQL se publica en `localhost:5433`. Puedes seguir el arranque con `docker compose logs -f backend frontend`.

En el primer arranque con el volumen vacío, PostgreSQL crea el esquema, carga los datos de ejemplo y sus carteles y añade tres cuentas de prueba. Las tres usan la contraseña `12345678`.

| Usuario | Rol |
| --- | --- |
| `admin` | `admin` |
| `taquilla` | `taquilla` |
| `usuario` | `cliente` |

Si ya tienes un volumen inicializado, puedes añadir estas cuentas con el siguiente comando. Si alguno de los nombres ya existe, se conserva esa cuenta.

```bash
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ScriptsSQL/Cargar_usuarios_demo.sql
```

Para detener CineTown, ejecuta `docker compose down`. Los datos quedan guardados en el volumen `postgres_data`. Los siguientes arranques reutilizan ese volumen y las credenciales con las que se inicializó PostgreSQL.

## Carteles de la cartelera

Para actualizar una base existente, ejecuta `ScriptsSQL/Agregar_carteles_cartelera.sql` antes de arrancar el backend actualizado. Con Docker Compose, desde la raíz del proyecto:

```bash
docker compose up -d db
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ScriptsSQL/Agregar_carteles_cartelera.sql
```

El script guarda las URLs de TMDB de las películas activas identificadas por título y año y se puede volver a ejecutar. Si recargas los datos de ejemplo, ejecútalo después de `Cargar_datos.sql`. La cartelera lee las URLs desde CineTown y el navegador carga los carteles desde el CDN de TMDB.

Para obtener carteles automáticamente, configura el **API Read Access Token** como `TMDB_API_TOKEN` o la **clave API v3** como `TMDB_API_KEY` en `config.properties` o en `.env` si usas Docker Compose. Si configuras ambos, CineTown usa el token de lectura. Reinicia el backend para cargar la configuración. Con Compose, ejecuta `docker compose up -d --build backend`. [Configuración de la API en TMDB](https://www.themoviedb.org/settings/api)

Sin credenciales de TMDB, el editor no puede buscar un cartel nuevo para la vista previa. Tampoco se obtiene uno automáticamente al crear una película, al editar una ficha que carece de cartel o al volver a ponerla en cartelera. Estas operaciones se completan igualmente. Las imágenes con URL ya guardada, incluidas las de los datos de ejemplo, se muestran si el navegador puede acceder al servidor de imágenes. Las fichas que carecen de imagen muestran «Sin cartel».

## Correo de confirmación

El envío de correo es opcional. Para activarlo, completa `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD` y `MAIL_FROM` en `.env` y aplica los cambios con `docker compose up -d backend`. Para ejecutar Spring Boot fuera de Docker, las mismas propiedades pueden definirse en `config.properties`. El remitente debe estar autorizado por el proveedor SMTP.

Si falta alguno de los cuatro valores, CineTown arranca y procesa las compras sin intentar enviar correo. El formulario sigue solicitando la dirección del comprador y muestra el código de compra en pantalla. Con SMTP configurado, el backend envía el resumen después de confirmar la transacción. Si falla la entrega, la compra conserva su confirmación y el error queda en los registros del backend.
