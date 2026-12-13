# OpenTimetable en Google Sheets

Implementación independiente bajo [licencia MIT](../LICENSE) con datos ficticios. El repositorio excluye los archivos históricos del centro.

## Instalación

1. Abre una hoja de cálculo nueva en el ordenador y elige **Extensiones → Apps Script**.
2. Crea dos archivos de secuencia de comandos, `Engine` y `Sheets`. Copia [Engine.gs](../src/Engine.gs) y [Sheets.gs](../src/Sheets.gs) respectivamente. Crea un archivo **HTML** llamado `sidebar` y sustituye su contenido por [sidebar.html](../src/sidebar.html).
3. En Configuración del proyecto, activa la opción para mostrar `appsscript.json` en el editor. Sustituye el manifiesto por [este archivo](../src/appsscript.json). Guarda y recarga la hoja. No hace falta publicar una aplicación web.
4. Elige **OpenTimetable → Crear ejemplo** y revisa los permisos para esta hoja y su interfaz. Si las pestañas ya existen, usa **Planificador**. Selecciona ES en el panel.
5. Pulsa **Ver conflictos**. El ejemplo contiene 12 sesiones y 5 incidencias. Con **Reparar** se proponen 4 filas. Revisa y pulsa **Aplicar cambios**. Comprueba que quedan cero conflictos y pulsa **Crear vista de clases y docentes**. Cada vista es una copia estática nueva con los recreos señalados.

## Configuración

Conserva las cabeceras originales y sustituye las filas de ejemplo. Usa códigos anónimos respetando mayúsculas y minúsculas.

- **OT_Slots** contiene el identificador, día, inicio, fin y tipo (`LESSON` o `BREAK`). Usa horas HH:MM. Evita solapamientos y añade los recreos de cada día. Cada identificador empieza con una letra inglesa y admite letras inglesas, números, guiones y guiones bajos hasta 24 caracteres.
- **OT_Lessons** contiene clase, materia, docente, sesiones semanales, franjas y bloqueo. Deja las franjas vacías para generarlas o escribe códigos separados por comas, por ejemplo `M1, T1`. Una X fija la fila completa. Para fijar solo una sesión, divide la fila y descuenta esa sesión del resto.
- **OT_Blocks** contiene tipo (`TEACHER` o `CLASS`), código y franja no disponible. Conserva al menos la cabecera.

**Reparar** prioriza lo ya asignado. **Generar** recalcula todas las filas sin bloqueo. Revisa el conjunto de cambios antes de aplicarlo. La escritura abarca los valores de la columna E de OT_Lessons, incluidas las filas sin cambios. Usa texto plano editable sin fórmulas ni celdas combinadas. Se conservan los formatos de las celdas originales. La vista copia los colores de fondo de la columna de materia.

Evita ediciones simultáneas. Si los datos cambian tras la vista previa, vuelve a generar la propuesta. Si se alcanza el límite de búsqueda, prueba con más franjas o revisa los bloqueos. No se guarda un horario parcial. Consulta los límites y pruebas en el [README](../README.md).
