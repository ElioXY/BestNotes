package app.bestnotes.shared.i18n

/**
 * Translations shared by Android and iOS. Keyed tables are used for new UI (tools, onboarding,
 * accessibility). [bySpanish] maps every Spanish UI text to English; both platforms translate
 * legacy screens through [translate] / [translateDynamic] (Android Compose wrappers and iOS
 * Localizable.strings generated from the same list). Spanish is the fallback for any missing key.
 */
object AppStrings {
    val supported: List<String> = listOf("es", "en")
    val rtlLanguages: Set<String> = setOf("ar", "he", "fa", "ur")

    fun normalize(language: String): String =
        language.trim().lowercase().substringBefore('-').takeIf { it in supported } ?: "es"

    fun isRtl(language: String): Boolean = language.trim().lowercase().substringBefore('-') in rtlLanguages

    private val tables: Map<String, Map<String, String>> = mapOf(
        "es" to mapOf(
            "onboarding.title" to "Escribe como quieras",
            "onboarding.step1.title" to "Dedo o lápiz",
            "onboarding.step1.body" to "Escribe con el dedo desde el primer día. Si tienes lápiz, tendrás más precisión, presión e inclinación.",
            "onboarding.step2.title" to "Cuadernos, PDF y lienzo infinito",
            "onboarding.step2.body" to "Crea cuadernos con plantillas, anota PDF o cambia a lienzo infinito para colocar ideas en cualquier sitio.",
            "onboarding.step3.title" to "Se guarda solo",
            "onboarding.step3.body" to "Tus trazos viven en el dispositivo. La nube es opcional y no hace falta cuenta para empezar.",
            "onboarding.start" to "Empezar a escribir",
            "onboarding.next" to "Siguiente",
            "onboarding.skip" to "Saltar",
            "settings.language" to "Idioma",
            "settings.highContrast" to "Alto contraste",
            "canvas.infinite" to "Lienzo infinito",
            "canvas.paged" to "Modo páginas",
            "toolbar.collapse" to "Ocultar herramientas",
            "toolbar.expand" to "Mostrar herramientas",
            "toolbar.dockTop" to "Barra arriba",
            "toolbar.dockBottom" to "Barra abajo",
            "a11y.page" to "Página con %d trazos, %d textos y %d imágenes",
            "a11y.empty" to "Página vacía",
            "storage.full" to "Queda muy poco espacio de almacenamiento. Guarda una copia y libera espacio; tus trazos no se borran.",
            "tool.pen" to "Bolígrafo",
            "tool.highlighter" to "Marcador",
            "tool.eraser" to "Borrador",
            "tool.lasso" to "Lazo",
            "tool.text" to "Texto",
            "tool.tape" to "Cinta",
            "tool.laser" to "Puntero láser",
            "tool.image" to "Insertar imagen",
            "tool.sticker" to "Pegatina",
            "tool.camera" to "Cámara",
            "tool.ruler" to "Regla",
            "tool.undo" to "Deshacer",
            "tool.redo" to "Rehacer",
            "canvas.tileCacheOn" to "Teselas activas",
            "canvas.tileCacheOff" to "Sin teselas",
            "page.more" to "Más",
            "page.moreTools" to "Más herramientas",
            "page.pages" to "Páginas",
            "page.ai" to "IA",
            "page.sticker" to "Sticker",
        ),
        "en" to mapOf(
            "onboarding.title" to "Write your way",
            "onboarding.step1.title" to "Finger or pencil",
            "onboarding.step1.body" to "Write with your finger from day one. If you have a pencil, you get more precision, pressure and tilt.",
            "onboarding.step2.title" to "Notebooks, PDF and infinite canvas",
            "onboarding.step2.body" to "Create notebooks from templates, annotate PDFs or switch to the infinite canvas to place ideas anywhere.",
            "onboarding.step3.title" to "Saved by itself",
            "onboarding.step3.body" to "Your strokes live on the device. The cloud is optional and no account is needed to start.",
            "onboarding.start" to "Start writing",
            "onboarding.next" to "Next",
            "onboarding.skip" to "Skip",
            "settings.language" to "Language",
            "settings.highContrast" to "High contrast",
            "canvas.infinite" to "Infinite canvas",
            "canvas.paged" to "Page mode",
            "toolbar.collapse" to "Hide tools",
            "toolbar.expand" to "Show tools",
            "toolbar.dockTop" to "Toolbar on top",
            "toolbar.dockBottom" to "Toolbar at bottom",
            "a11y.page" to "Page with %d strokes, %d texts and %d images",
            "a11y.empty" to "Empty page",
            "storage.full" to "Storage is almost full. Save a backup and free some space; your strokes are kept.",
            "tool.pen" to "Pen",
            "tool.highlighter" to "Highlighter",
            "tool.eraser" to "Eraser",
            "tool.lasso" to "Lasso",
            "tool.text" to "Text",
            "tool.tape" to "Tape",
            "tool.laser" to "Laser pointer",
            "tool.image" to "Insert image",
            "tool.sticker" to "Sticker",
            "tool.camera" to "Camera",
            "tool.ruler" to "Ruler",
            "tool.undo" to "Undo",
            "tool.redo" to "Redo",
            "canvas.tileCacheOn" to "Tiles on",
            "canvas.tileCacheOff" to "No tiles",
            "page.more" to "More",
            "page.moreTools" to "More tools",
            "page.pages" to "Pages",
            "page.ai" to "AI",
            "page.sticker" to "Sticker",
        ),
    )

    /** Spanish UI text → English, one "es=en" pair per line. */
    private val legacyTsv: String = """
Aceptar=OK
Cancelar=Cancel
Cerrar=Close
Guardar=Save
Eliminar=Delete
Crear=Create
Añadir=Add
Duplicar=Duplicate
Listo=Done
Todos=All
Ninguno=None
Nunca=Never
Error=Error
No se pudo=Could not
No se pudo exportar=Could not export
No se pudo importar=Could not import
No se pudo autenticar=Could not sign in
No se pudo guardar en la base de datos local=Could not save to the local database
No se pudo leer el archivo=Could not read the file
Archivo de copia no válido=Invalid backup file
No se pudo importar el PDF. Comprueba que el archivo sea válido.=Could not import the PDF. Check that the file is valid.
Cuaderno=Notebook
Documento=Document
Este dispositivo=This device
Nombre=Name
Título=Title
Texto=Text
Papel=Paper
Color=Color
Liso=Blank
Rayas=Ruled
Estrecho=Narrow
Cuadrícula=Grid
Puntos=Dots
Milimétrico=Graph
Música=Music
Cornell=Cornell
Vertical=Portrait
Horizontal=Landscape
Blanco=White
Marfil=Ivory
Amarillo=Yellow
Verde=Green
Oscuro=Dark
Claro=Light
Automático=Automatic
Sistema=System
Serif=Serif
Mono=Mono
Manuscrita=Handwriting
Búsqueda=Search
Importar PDF=Import PDF
Ajustes=Settings
Buscar cuadernos=Search notebooks
Sin carpeta=No folder
Carpeta=Folder
Eliminar carpeta=Delete folder
Empieza con una plantilla=Start with a template
Mis cuadernos=My notebooks
Toca una plantilla para crear una nota=Tap a template to create a note
Aún no hay cuadernos=No notebooks yet
Sin resultados=No results
Sin resultados.=No results.
Usa una plantilla, el botón + o importa un PDF.=Use a template, the + button or import a PDF.
Toca una plantilla, el botón + o importa un PDF.=Tap a template, the + button or import a PDF.
Prueba con otro título.=Try another title.
Nuevo cuaderno=New notebook
¿Eliminar cuaderno?=Delete notebook?
Nueva carpeta=New folder
Mover a carpeta=Move to folder
Quitar de favoritos=Remove from favorites
Añadir a favoritos=Add to favorites
✓ Sin carpeta=✓ No folder
Volver=Back
Renombrar cuaderno=Rename notebook
Ocultar regla=Hide ruler
Eliminar selección=Delete selection
Girar selección 90°=Rotate selection 90°
Ampliar selección=Enlarge selection
Reducir selección=Shrink selection
Detener grabación=Stop recording
Grabar audio=Record audio
Ajustes del bolígrafo=Pen settings
Detener reproducción=Stop playback
Reproducir grabación=Play recording
Eliminar grabación=Delete recording
Esta página no está disponible.=This page is not available.
Alejar=Zoom out
Acercar=Zoom in
Añadir texto=Add text
Cerrar ajustes=Close settings
Punta=Nib
Pluma=Fountain pen
Bolígrafo=Pen
Pincel=Brush
Trazo=Stroke
Sólido=Solid
Guiones=Dashed
Borrador=Eraser
Por trazo=By stroke
Por píxel=By pixel
No se pudo iniciar la grabación de audio.=Could not start audio recording.
No se pudo abrir la imagen.=Could not open the image.
Activa el permiso de micrófono para grabar audio.=Allow microphone access to record audio.
Grosor=Thickness
Presión=Pressure
Estabilización=Stabilization
Ancho del subrayador=Highlighter width
Activar=Enable
Activa=Enable
Desactivada=Off
Sincronización=Sync
Sincronización en la nube=Cloud sync
Sincronización automática=Automatic sync
Error de sincronización=Sync error
Sincronizar ahora=Sync now
Sesión cerrada=Signed out
Cerrar sesión=Sign out
Cuenta=Account
Servidor=Server
Estado=Status
Dispositivo=Device
Última sincronización=Last sync
Sincronizando…=Syncing…
Iniciar sesión=Sign in
Crear cuenta=Create account
Email=Email
Contraseña (mín. 6 caracteres)=Password (min. 6 characters)
Solo se envía una clave derivada con PBKDF2-SHA256; la contraseña nunca sale del dispositivo.=Only a key derived with PBKDF2-SHA256 is sent; the password never leaves the device.
Creando cuenta y sincronizando…=Creating account and syncing…
Iniciando sesión…=Signing in…
Conectando…=Connecting…
Crear cuenta y sincronizar=Create account and sync
Cada 45 s si hay conexión=Every 45 s when online
Los cuadernos, PDF, trazos y carpetas se sincronizan con resolución de conflictos último-en-escribir.=Notebooks, PDFs, strokes and folders sync with last-writer-wins conflict resolution.
URL del servidor=Server URL
Aloja el servidor incluido en el repositorio (server/) en Railway, Fly.io o tu propio servidor.=Host the server included in the repository (server/) on Railway, Fly.io or your own server.
Inteligencia artificial=Artificial intelligence
Escritura y papel=Writing and paper
Datos y dispositivo=Data and device
Tema=Theme
Idioma=Language
Español=Spanish
Accesibilidad=Accessibility
Alto contraste=High contrast
Funciones=Features
Sin API key=No API key
Plantilla, puente y gestos=Template, bridge and gestures
Copias de seguridad=Backups
BestNotes 2.0.0 · Apps nativas Android e iOS con lógica compartida. La app web anterior sigue disponible como referencia.=BestNotes 2.0.0 · Native Android and iOS apps with shared logic. The old web app is still available for reference.
BestNotes 2.1.0 · Apps nativas Android e iOS con lógica KMP compartida, vista dividida, carpetas, formas automáticas y ventana flotante.=BestNotes 2.1.0 · Native Android and iOS apps with shared KMP logic, split view, folders, shape recognition and floating window.
Proveedor=Provider
API key=API key
Ocultar=Hide
Ver=Show
Tu clave se guarda solo en este dispositivo y viaja directamente al proveedor que elijas.=Your key is stored only on this device and goes directly to the provider you choose.
Modelo=Model
Modelo sugerido=Suggested model
Otro modelo=Other model
URL base (opcional)=Base URL (optional)
URL base (obligatoria)=Base URL (required)
Usar la URL del proveedor=Use the provider URL
Instrucciones del sistema (opcional)=System instructions (optional)
Instrucciones del sistema=System instructions
Probando conexión…=Testing connection…
Error de conexión=Connection error
Probando…=Testing…
Probar conexión=Test connection
Plantilla del papel=Paper template
Color del papel=Paper color
Fuente de texto=Text font
Rechazo de palma=Palm rejection
Rechazo de palma (PencilKit)=Palm rejection (PencilKit)
Formas automáticas (experimental)=Shape recognition (experimental)
Formas automáticas=Shape recognition
Cinta adhesiva (tape)=Tape
Lazo de selección=Selection lasso
Mostrar números de página=Show page numbers
Copia exportada=Backup exported
Copia de BestNotes=BestNotes backup
Exportar copia de seguridad=Export backup
Restaurar copia de seguridad=Restore backup
Nombre de este dispositivo=Name of this device
Nombre guardado=Name saved
Guardar nombre=Save name
No se pudo exportar la copia.=Could not export the backup.
No se pudo abrir el archivo.=Could not open the file.
Archivo de copia no válido.=Invalid backup file.
No se pudo exportar el texto=Could not export the text
No se pudo abrir el archivo PDF.=Could not open the PDF file.
No se pudo leer el PDF.=Could not read the PDF.
El PDF no es válido o está cifrado.=The PDF is not valid or is encrypted.
Almacenamiento lleno=Storage full
No se pudo guardar. Guarda una copia y libera espacio; tus trazos siguen en la app.=Could not save. Save a backup and free some space; your strokes remain in the app.
No se pudo procesar la imagen.=Could not process the image.
Asistente IA=AI assistant
(Sin respuesta)=(No reply)
Error de conexión con la IA=Connection error with the AI
Añade tu API key en Ajustes → IA=Add your API key in Settings → AI
Configura la URL base del proveedor=Set the provider base URL
URL del proveedor no válida=Invalid provider URL
Pregunta o instrucción=Question or instruction
Resumir=Summarize
Corregir=Proofread
Traducir a inglés=Translate to English
inglés=English
Preguntar=Ask
Escribe una pregunta=Type a question
Pensando…=Thinking…
Esta página no tiene texto; la IA puede responder preguntas generales igualmente.=This page has no text; the AI can still answer general questions.
Insertar en la página=Insert on page
Añadir sticker=Add sticker
Buscar en el cuaderno=Search notebook
Palabra o frase=Word or phrase
Escribe para buscar en los textos de todas las páginas.=Type to search the text of every page.
Compartir y exportar=Share and export
Exportar=Export
Exportar a PDF=Export to PDF
Con trazos, textos e imágenes=With strokes, text and images
Generando PDF…=Creating PDF…
PDF exportado=PDF exported
No se pudo exportar el PDF=Could not export the PDF
Exportar página a PNG=Export page as PNG
Imagen de la página actual=Image of the current page
No hay páginas para exportar=No pages to export
Generando PNG…=Creating PNG…
PNG exportado=PNG exported
Exportar texto (Markdown)=Export text (Markdown)
Ideal para Obsidian, Notion o IA=Great for Obsidian, Notion or AI
Markdown exportado=Markdown exported
Copiar referencia=Copy reference
Para pegar en otras apps=To paste into other apps
Copiado al portapapeles=Copied to clipboard
Páginas y papel=Pages and paper
PAPEL DE ESTA PÁGINA=PAPER FOR THIS PAGE
Papel de esta página=Paper for this page
PÁGINAS=PAGES
Añadir página=Add page
+ Añadir página=+ Add page
Duplicar página=Duplicate page
Eliminar página=Delete page
Orientación=Orientation
Color=Color
Escribe una dirección web válida, por ejemplo example.com=Type a valid web address, for example example.com
Navegador=Browser
Pega un enlace de YouTube o un ID de 11 caracteres=Paste a YouTube link or an 11-character ID
Herramientas de estudio=Study tools
DOS NOTAS A LA VEZ=TWO NOTES AT ONCE
Dos notas a la vez=Two notes at once
Crea un cuaderno nuevo para estudiar dos notas en paralelo.=Create a new notebook to study two notes side by side.
Abrir al lado=Open beside
+ Cuaderno nuevo y dividir=+ New notebook and split
25 min=25 min
5 min=5 min
Pausar=Pause
Iniciar=Start
Reiniciar=Reset
Tareas=Tasks
Nueva tarea=New task
No hay tareas. Añade una para tu próxima sesión de estudio.=No tasks yet. Add one for your next study session.
Eliminar tarea=Delete task
NAVEGADOR Y YOUTUBE=BROWSER AND YOUTUBE
Navegador y YouTube=Browser and YouTube
example.com o enlace de YouTube=example.com or YouTube link
Ventana web=Web window
Ventana YouTube=YouTube window
Se abren en una ventana flotante dentro de BestNotes. Puedes moverla y cambiar su tamaño.=They open in a floating window inside BestNotes. You can move it and resize it.
Arrastrar ventana=Drag window
Cerrar ventana=Close window
Pomodoro=Pomodoro
Personalizar tiempo=Custom time
El temporizador sigue en una ventana flotante mientras escribes.=The timer stays in a floating window while you write.
¡Tiempo!=Time's up!
Temporizador Pomodoro=Pomodoro timer
Cerrar Pomodoro=Close Pomodoro
Dirección web o enlace de YouTube=Web address or YouTube link
Ir=Go
Limpiar=Clear
Abrir en flotante=Open floating
La ventana flotante sigue abierta mientras escribes.=The floating window stays open while you write.
Personalizar barra=Customize bar
Personalizar barra superior=Customize top bar
En la barra de arriba=In the top bar
Añadir a la barra=Add to the bar
Elige hasta 5 accesos para la barra de arriba. Usa las flechas para ordenar.=Pick up to 5 shortcuts for the top bar. Use the arrows to sort them.
Máximo 5 accesos.=Up to 5 shortcuts.
Sin accesos=No shortcuts
La barra de arriba no tiene accesos. Añade alguno abajo.=The top bar has no shortcuts. Add one below.
Quitar=Remove
Subir=Move up
Bajar=Move down
Cancelar=Cancel
Estudio=Study
Buscar=Search
Páginas y papel=Pages and paper
Pizarra=Whiteboard
Lienzo infinito para ideas y esquemas.=Infinite canvas for ideas and mind maps.
Renombrar carpeta=Rename folder
Compartir=Share
Imagen=Image
Cámara=Camera
Detener=Stop
Grabar=Record
Cerrar vista dividida=Close split view
No se pudo abrir la imagen.=Could not open the image.
Esta página no está disponible.=This page is not available.
Renombrar cuaderno=Rename notebook
Guardar=Save
Apariencia=Appearance
Escritura=Writing
En iOS la tinta usa el motor nativo PencilKit: Apple Pencil, presión, inclinación, goma, lazo y regla funcionan con las herramientas nativas.=On iOS ink uses the native PencilKit engine: Apple Pencil, pressure, tilt, eraser, lasso and ruler work with the native tools.
Copia de seguridad=Backup
PDF guardados=Saved PDFs
Cuadernos=Notebooks
URL del servidor no válida=Invalid server URL
Respuesta del servidor no válida=Invalid server response
Introduce la URL del servidor=Enter the server URL
Email y contraseña (mín. 6 caracteres) obligatorios=Email and password (min. 6 characters) are required
Activa la sincronización en Ajustes → Sincronización=Turn on sync in Settings → Sync
El PDF no es válido o está cifrado.=The PDF is not valid or is encrypted.
En blanco=Blank
Un cuaderno libre para lo que surja.=A free notebook for whatever comes up.
Cuaderno nuevo=New notebook
Apuntes, preguntas clave y repaso.=Notes, key questions and review.
Apuntes Cornell=Cornell notes
Notas de clase=Class notes
Título y fecha listos para cada lección.=Title and date ready for every lesson.
Planificador=Planner
Tu semana de estudio en una hoja.=Your study week on one page.
Planificador semanal=Weekly planner
Vocabulario=Vocabulary
Palabra, significado y ejemplo.=Word, meaning and example.
Preparar examen=Exam prep
Temas, fórmulas y dudas en un sitio.=Topics, formulas and questions in one place.
Ejercicios=Exercises
Cuadrícula para cuentas y gráficas.=Grid for sums and graphs.
Ejercicios de mates=Math exercises
Tema de la clase:=Lesson topic:
Fecha: ____________________=Date: ____________________
Preguntas clave=Key questions
Apuntes=Notes
Clase: ______________________________=Class: ______________________________
Ideas clave=Key ideas
Semana del ______________=Week of ______________
Lun=Mon
Mar=Tue
Mié=Wed
Jue=Thu
Vie=Fri
Sáb=Sat
Dom=Sun
Prioridades de la semana=Priorities for the week
Vocabulario · ________________________=Vocabulary · ________________________
Palabra          Significado          Ejemplo=Word          Meaning          Example
Preparar examen: ______________________=Exam prep: ______________________
Temas que entran=Topics covered
Fórmulas y definiciones clave=Key formulas and definitions
Dudas para preguntar en clase=Questions to ask in class
Bloque / tema: ________________________=Unit / topic: ________________________
Mover=Move
Dibujar=Draw
falta API key (Ajustes → IA)=API key missing (Settings → AI)
1 cuaderno=1 notebook
1 página=1 page
    Páginas=Pages
Modo=Mode
Página=Page
copia=copy
Cuaderno nuevo y dividir=New notebook and split
Activa el permiso de micrófono en Ajustes para grabar audio.=Allow microphone access in Settings to record audio.
Grabación=Recording
La grabación está dañada.=The recording is damaged.
No se pudo reproducir el audio.=Could not play the audio.
Política de privacidad=Privacy policy
Soporte=Support
Privacidad y soporte=Privacy and support
Crear cuaderno=Create notebook
Pizarras=Whiteboards
Importar documentos=Import documents
Crear carpeta=Create folder
Documento de texto=Text document
Empieza a escribir…=Start typing…
Guardado automático=Saved automatically
1 palabra=1 word
%lld palabras=%lld words
Restablecer zoom=Reset zoom
BestNotes 2.3.0 · Apps nativas Android e iOS con lógica KMP compartida.=BestNotes 2.3.0 · Native Android and iOS apps with shared KMP logic.
    """.trimIndent()

    private val bySpanish: Map<String, String> = buildMap {
        for (line in legacyTsv.lineSequence()) {
            val idx = line.indexOf('=')
            if (idx <= 0) continue
            val es = line.substring(0, idx)
            val en = line.substring(idx + 1)
            if (es !in this) put(es, en)
        }
        // Keyed tables also translate when their Spanish text arrives from legacy screens.
        for (key in tables.getValue("es").keys) {
            val es = tables.getValue("es").getValue(key)
            val en = tables.getValue("en").getValue(key)
            if (es !in this) put(es, en)
        }
    }

    fun t(key: String, language: String): String {
        val lang = normalize(language)
        return tables[lang]?.get(key) ?: tables.getValue("es")[key] ?: key
    }

    fun table(language: String): Map<String, String> = tables[normalize(language)] ?: tables.getValue("es")

    fun allKeys(): List<String> = tables.getValue("es").keys.sorted()

    /** Direct translation of a Spanish UI text; returns it unchanged when there is no English entry. */
    fun translate(text: String, language: String): String {
        if (normalize(language) == "es") return text
        return bySpanish[text] ?: translateDynamic(text, language)
    }

    private val rules: List<Pair<Regex, (MatchResult) -> String>> = listOf(
        Regex("^Página (\\d+)$") to { m -> "Page ${m.groupValues[1]}" },
        Regex("^Página (\\d+) de (\\d+)$") to { m -> "Page ${m.groupValues[1]} of ${m.groupValues[2]}" },
        Regex("^PÁGINAS \\((\\d+)\\)$") to { m -> "PAGES (${m.groupValues[1]})" },
        Regex("^Páginas \\((\\d+)\\)$") to { m -> "Pages (${m.groupValues[1]})" },
        Regex("^Página (\\d+) · (\\d+) coincidencias?$") to { m ->
            val n = m.groupValues[2].toInt()
            "Page ${m.groupValues[1]} · $n ${if (n == 1) "match" else "matches"}"
        },
        Regex("^(\\d+) páginas? · (\\d+)$") to { m ->
            val n = m.groupValues[1].toInt()
            "$n ${if (n == 1) "page" else "pages"} · ${m.groupValues[2]}"
        },
        Regex("^(\\d+) cuadernos?$") to { m ->
            val n = m.groupValues[1].toInt()
            "$n ${if (n == 1) "notebook" else "notebooks"}"
        },
        Regex("^(\\d+) páginas?$") to { m ->
            val n = m.groupValues[1].toInt()
            "$n ${if (n == 1) "page" else "pages"}"
        },
        Regex("^(\\d+) palabras?$") to { m ->
            val n = m.groupValues[1].toInt()
            "$n ${if (n == 1) "word" else "words"}"
        },
        Regex("^Grabación (\\d+)$") to { m -> "Recording ${m.groupValues[1]}" },
        Regex("^● Grabando (\\d+:\\d+)$") to { m -> "● Recording ${m.groupValues[1]}" },
        Regex("^Copia importada · (\\d+) elementos$") to { m -> "Backup imported · ${m.groupValues[1]} items" },
        Regex("^Sincronizado · (\\d+) descargados, (\\d+) enviados$") to { m ->
            "Synced · ${m.groupValues[1]} downloaded, ${m.groupValues[2]} uploaded"
        },
        Regex("^Conexión correcta · (.+)$") to { m -> "Connection OK · ${m.groupValues[1]}" },
        Regex("^Grosor · (.+)$") to { m -> "Thickness · ${m.groupValues[1]}" },
        Regex("^Presión · (\\d+)%$") to { m -> "Pressure · ${m.groupValues[1]}%" },
        Regex("^Estabilización · (\\d+)%$") to { m -> "Stabilization · ${m.groupValues[1]}%" },
        Regex("^Ancho del subrayador · (\\d+)$") to { m -> "Highlighter width · ${m.groupValues[1]}" },
        Regex("^Eliminar (.+)$") to { m -> "Delete ${m.groupValues[1]}" },
        Regex("^Mover «(.+)»$") to { m -> "Move \"${m.groupValues[1]}\"" },
        Regex("^Se borrarán «(.+)» y todas sus páginas de este dispositivo\\.$") to { m ->
            "\"${m.groupValues[1]}\" and all its pages will be deleted from this device."
        },
    )

    /** Translates dynamic UI texts built at runtime ("Página 3", "4 cuadernos", "Grabación 2"...). */
    fun translateDynamic(text: String, language: String): String {
        if (normalize(language) == "es") return text
        bySpanish[text]?.let { return it }
        var result = text
        for ((regex, build) in rules) {
            val match = regex.matchEntire(result)
            if (match != null) {
                result = build(match)
                break
            }
        }
        result = result.replace(" · falta API key (Ajustes → IA)", " · API key missing (Settings → AI)")
        return result
    }
}
