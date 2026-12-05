# Cambios del cliente — entorno de prueba

La demo local está aislada y usa datos ficticios. Esta versión está destinada a pruebas y no debe probarse contra la base de producción.

## Iniciar

Con Node 20.19 o posterior, desde esta carpeta:

```sh
npm run preview:test
```

Abrir http://localhost:4010. Para volver a compilar después de editar, detener con Ctrl+C y ejecutar el mismo comando.

| Rol | Email | Contraseña de prueba |
|---|---|---|
| Administradora | admin@morowa.local | MorowaDemo2026! |
| Vendedora | vendedora@morowa.local | MorowaDemo2026! |
| Clienta activa | clienta0@example.invalid | MorowaDemo2026! |

El servidor usa memoria, con personas y movimientos ficticios. Los cambios se pierden al reiniciarlo. No envía correos reales, aunque exista un proveedor configurado en `.env`. No conecta a MySQL en este modo. La persistencia MySQL del proyecto se conserva para una futura prueba con una base exclusiva; la migración se verificó en una base MySQL local exclusiva antes de publicar. El servidor guarda un respaldo previo en `app_migration_backups` al migrar por primera vez.

## Recorrido para validar con el cliente

1. Crear una cuenta desde «Sumate al Club»: nombre y apellido, email, celular, cumpleaños, contraseña y aceptación de textos de prueba. Promociones opcionales.
2. Entrar como administradora. En Pendientes, aprobar el registro; cuenta corriente comienza en No. La clienta ingresa con su email y la contraseña que eligió. Se emite una sola bienvenida.
3. Para una cuenta precargada, abrir la ficha y copiar el enlace de activación. Abrirlo en otra sesión: pide contraseña, aceptación y datos faltantes. Vence en 48 horas y sirve una vez. La recuperación de una cuenta activa vence en cuatro horas. En demo, este enlace sustituye la recepción de un correo real.
4. Registrar compras ingresando el total pagado que figura en el ticket. Con voucher, comprobar el mínimo sobre el total pagado más el descuento y los puntos sobre el total pagado; verificar el número de ticket de ocho dígitos, duplicados por punto de venta y canje en el mismo resumen.
5. Desde el portal, subir una foto de ticket. Desde Pendientes, revisar y aprobar, rechazar o pedir información. No acredita puntos antes de aprobar.
6. Probar Campañas, Mensajes programados, Usuarios, plantillas automáticas e importación con vista previa. Los eventos de entrega/rebote de email se pueden simular desde Mensajes.
7. En Reportes, seleccionar período, exportar Excel o imprimir/guardar PDF. Los registros históricos sin fecha de emisión de voucher se muestran por separado.
8. Entrar como vendedora para verificar restricciones: no puede aprobar registros, cambiar cuenta corriente, administrar usuarios, configuración, importaciones ni reportes.
9. En Clientas, combinar los filtros de Club, cuenta corriente y puntos por vencer; verificar el orden, la paginación de 50 y que toda la fila abra la ficha.
10. En Configuración, modificar una solapa, cambiar a otra y verificar que se conserven los cambios. Al salir sin guardar se pide confirmación; restaurar un mensaje automático tampoco se aplica hasta guardar.
11. Enviar un ticket con cuenta activa y luego pasar la cuenta a Vencida: la aprobación requiere autorización explícita de administración y queda registrada en auditoría.
12. Antes de importar saldos, revisar la lista de cambios de estado y las filas omitidas. Si se supera el porcentaje configurado, confirmar expresamente. Si los datos cambian mientras se revisa el resumen, volver a generarlo antes de aplicar.
13. En el portal móvil, abrir «Cargar compra» desde Inicio, adjuntar la foto y verificar que la solicitud aparezca en Movimientos como «En revisión». En Perfil, cambiar el celular con código de área y verificar que el cumpleaños no sea editable.
14. Canjear un voucher en caja sin compra y verificar «Falta cargar la compra». Cargarla después y comprobar que el voucher queda vinculado sin volver a canjearlo. Si no alcanza el mínimo, verificar que su aprobación requiere administración. Probar también la anulación dentro del plazo permitido.
15. En Configuración, cargar una imagen de código de barras, guardar y comprobar que el equipo puede verla y que no se incluye en el estado recibido por la clienta.
16. Importar saldos, revisar los avisos al volver a cargar el mismo archivo o uno con fecha anterior, y confirmar que no se aplican sin aceptación expresa. Deshacer la importación y comprobar que se restauran saldos y estados; si una cuenta se modificó después, la operación debe rechazarse sin cambios parciales.
17. En Mensajes, crear un envío y comprobar el recuento de destinatarias, consentimiento, límite mensual, historial y estado del email. Las destinatarias de envíos programados se calculan nuevamente al momento de enviarlos.
18. En Reportes, consultar mejores clientas y usuarias de vouchers; probar un período sin datos y exportar el resultado.
19. En Reportes, consultar inversión en vouchers, vista anual y comparativa mensual. Verificar el gráfico, la elección de orden y el Excel. Los importes de descuentos porcentuales sin compra vinculada se indican como pendientes.
20. En Configuración → Mensajes automáticos, abrir una plantilla desde la tabla, editar el borrador y enviar una prueba sin guardar. Probar los canales disponibles y guardar solo después de revisar. Invitaciones, recuperación y activación de equipo deben conservar `{link}` en el cuerpo, nunca en el título. Si alguna de estas plantillas está deshabilitada, la recuperación por email queda temporalmente indisponible para todas las cuentas para evitar revelar si una dirección existe.
21. En Importar Excel, descargar la plantilla de clientas, completar la hoja «Clientas» e importarla. La hoja «Ejemplo» no se importa. Probar celulares completos con código de área y verificar que los números que no se pueden identificar queden para revisión.
22. En Vouchers, comprobar el resumen del mes y abrir el reporte de inversión desde el enlace. El reporte distingue regalos, vouchers por puntos y de campañas.
23. Importar clientas de prueba y, desde Pendientes → Sin activar, programar las invitaciones en tandas. Comprobar el límite diario en hora argentina, el avance y la cancelación de las que todavía no se pusieron en cola. Las cuentas activadas o que dejaron de ser elegibles antes de su turno se omiten.
24. Crear una campaña de puntos segmentada y registrar compras de clientas elegibles y no elegibles. Verificar la estimación en caja, el aviso en el portal y el detalle en movimientos. Finalizar la campaña, confirmar que no se puede editar ni reactivar y que no genera nuevos avisos, beneficios ni puntos multiplicados.
25. En Configuración → Mensajes automáticos, crear un mensaje personalizado. Confirmar que no se puede activar sin una prueba enviada de esa versión; en demo usar «Simular envío de prueba» (no envía correo real). Activarlo, verificar consentimiento, frecuencia, límite de promociones, canales e historial; probar apagarlo, duplicarlo y borrarlo.
26. Como administradora, abrir Historial, filtrar por clienta, tipo, responsable, fecha y estado, y exportar Excel. Como vendedora, comprobar que el historial general no está disponible y que sí se puede consultar desde Movimientos en una ficha.
27. Desde la ficha, editar nombre, apellido, celular, cumpleaños y nombre en Ninox. Como vendedora, solicitar un cambio de email; como administradora, aprobarlo o rechazarlo en Pendientes. La aprobación invalida los enlaces y sesiones anteriores.
28. En Vouchers, buscar por clienta o código, filtrar por estado y recorrer la tabla paginada. Desde «Configurar», modificar la vigencia, desactivar o quitar una opción y comprobar que no se ofrece para nuevas solicitudes; los vouchers ya emitidos conservan sus condiciones.
29. En una importación de saldos, buscar una clienta por nombre o email, habilitar explícitamente su cuenta si corresponde y, para una fila marcada BLOQUEADA, elegir si bloquearla. Revisar el resumen antes de confirmar y comprobar que deshacer restaure también la habilitación anterior.
30. Configurar el horario argentino de un automático y comprobar que espera al próximo horario después del evento o de que termine la frecuencia mínima; cambiarlo exige enviar una nueva prueba de esa versión. Si se acumulan compras, verificar que se envía solo el aviso de la más reciente, después de su propia demora.
31. Cambiar las bases o la privacidad y guardar. Al ingresar al portal, una clienta que aceptó versiones anteriores debe revisar y aceptar las nuevas; sus preferencias promocionales no cambian.
32. En Usuarios, agregar al equipo a una clienta activa existente usando su email y confirmar la vinculación. La cuenta conserva su contraseña y puede cambiar entre panel y portal. Una vendedora no puede registrar ni aprobar sus propias operaciones. Al desactivar su acceso al equipo, debe conservar el portal; al reactivarlo vuelve a tener ambas vistas.
33. Crear una campaña con aviso inicial, recordatorio antes del final o ambos; comprobar días, horario argentino, pausa, consentimiento y límite promocional. Si ambos avisos quedaron pendientes durante una interrupción, se envía solo el más reciente.
34. En Mensajes automáticos, configurar días y horarios de vencimientos y el momento del regalo de cumpleaños. En Reportes → Recompra, revisar las primeras compras registradas y las recompras dentro de 60 días.
35. Ingresar como integrante del equipo con email personal y elegir «Sumarme al Club». Completar los datos y aceptar los textos actuales; mientras se revisa la solicitud se conserva el panel. Tras su aprobación, usar el cambio de vista y verificar que no pueda operar sobre su propia ficha como vendedora.
36. En Configuración → Textos del Club, previsualizar y publicar un cambio; revisar el historial de cada texto. Solo se conservan las versiones anteriores y nuevas desde la habilitación de este historial.
37. En Configuración → Mensajes automáticos, calcular la audiencia de vencimientos o cumpleaños con un borrador y comprobar que el cálculo no envía mensajes. Probar también el editor y la vista previa en campañas y mensajes.
38. Configurar los puntos de venta y su opción predeterminada; modificar el plazo de urgencia para compras sin cargar y verificar la indicación en Pendientes.

## Implementado para pruebas

- Registro y acceso por email, sin DNI como credencial; validación de celular argentino y cumpleaños; contraseña propia en autorregistro y activación por enlace para precargas.
- Consentimientos separados y versiones de textos aceptados, respuesta neutral de recuperación, una bienvenida por activación.
- Reaceptación explícita de las bases y privacidad cuando cambian, sin alterar los consentimientos promocionales.
- Vinculación de una clienta activa existente con el equipo o solicitud de ficha desde una cuenta personal de equipo, y cambio entre portal y panel tras su aprobación; se impiden las autooperaciones de vendedoras. La cuenta compartida de ventas no puede solicitar una ficha.
- Roles, administración de equipo, revocación de sesiones al deshabilitar o cambiar rol, cierre por inactividad, auditoría.
- Cuenta corriente independiente del estado del club: la importación actualiza Activa/Vencida según el umbral de +90 días y respeta Bloqueada. Las operaciones restringidas requieren autorización explícita de la administradora.
- Puntos retenidos hasta activación durante 30 días, vencimiento desde la compra, control de tickets duplicados, vouchers y anulaciones sin saldo negativo por esa operación.
- Fotos comprimidas de tickets con acceso exclusivo del equipo; hasta tres pendientes para cargas de la clienta y antigüedad de hasta 30 días. Las cargas del equipo para revisión no están sujetas a ese límite.
- Campañas con multiplicador, aviso, regalo fijo/porcentual o bono, segmentación, fechas de envío y vigencia, pausa/duplicado y borradores locales. Límite de cuatro promociones manuales y automáticas por clienta al mes.
- Las campañas admiten aviso inicial y/o recordatorio configurable antes de finalizar. Los avisos ya procesados no se repiten; la audiencia y el límite se comprueban en cada envío.
- La finalización de campañas es irreversible y queda auditada. Las compras nuevas conservan la campaña multiplicadora aplicada y sus puntos base; las compras anteriores sin ese detalle no se atribuyen a una campaña. Si coinciden varias con el mismo multiplicador máximo, se muestran todas y los resultados de esas campañas se superponen.
- Historial unificado de mensajes y email con búsqueda, filtros, paginación y reintentos; los envíos nuevos vinculan explícitamente su mensaje de portal. Los registros antiguos ambiguos permanecen separados para evitar asociaciones incorrectas.
- Historial general para administración y por clienta para el equipo, con filtros, exportación y eventos de auditoría completos. Para registros anteriores sin auditoría se muestran solo los datos disponibles; el responsable o momento de eventos antiguos no se inventa.
- Datos de ficha editables por el equipo, con normalización de celulares completos y cambios registrados. Las vendedoras pueden solicitar cambios de email; solo administración los aprueba o rechaza, con comprobación de duplicados y revocación de accesos al aprobar.
- Importación CSV/XLSX con plantilla de clientas en Excel, normalización de celulares completos, validaciones, email único, advertencias de archivo de saldos repetido o anterior y deshacer la última importación con controles de cambios posteriores. Las importaciones antiguas de saldos sin respaldo no se pueden deshacer automáticamente.
- Reportes de ventas registradas en el Club, clientas, vencimientos, vouchers, embudo, cuenta corriente, control, puntos/regalos pendientes, campañas y recompra; exportación Excel e impresión A4.
- Reportes de inversión, comparación mensual y vista anual sobre compras registradas en el Club. Los puntos vencidos son los registrados y la equivalencia monetaria solo se muestra si el catálogo tiene una relación única.
- Plantillas automáticas en tabla y detalle; selección de canal y vistas previas separadas para email y portal. El editor también se usa en campañas, mensajes y automáticos personalizados. La leyenda de baja se agrega al email promocional automáticamente. La prueba usa el borrador sin guardarlo.
- La estimación de audiencia para avisos de puntos, vouchers y cumpleaños simula el procesamiento con el borrador en el momento de la consulta, sin guardar ni enviar; no garantiza destinatarias futuras. Las lecturas del portal se distinguen de las aperturas de email, que no se registran.
- Los cambios de bases, privacidad y condiciones de canje registran texto y versión anteriores y nuevos. No se pueden reconstruir versiones anteriores al inicio de ese historial.
- Los avisos de puntos y vouchers admiten horario argentino opcional; el segundo aviso de puntos tiene días configurables. El regalo de cumpleaños puede emitirse el día, días antes o el lunes de esa semana.
- El reporte de recompra distingue la métrica anterior de las primeras compras registradas en el período y su recompra dentro de 60 días. El porcentaje usa únicamente cohortes con el plazo completo; no puede identificar compras anteriores que no estén registradas.
- Mensajes automáticos personalizados con disparadores de primera compra, inactividad, aniversario, puntos, canje, estado de cuenta y compra; destinatarias por cuenta, frecuencia y canales. Exigen prueba enviada de la versión exacta antes de activarse; se registran en historial y auditoría y respetan consentimiento y límite promocional.
- Invitaciones programadas en tandas persistentes, con límite configurable de 1 a 50 por día, confirmación de la lista, cancelación de lo no procesado y reanudación del trabajo al iniciar la API. Una clienta invitada recientemente o con email ambiguo queda fuera de la tanda.
- Catálogo y regalos desactivables, vigencia configurable por voucher de puntos, opción de quitar del catálogo, acceso directo a su configuración y tabla de vouchers con filtros y paginación. Los regalos desactivados no se emiten para nuevas activaciones o cumpleaños; los ya emitidos siguen vigentes. Guardado de configuración y formularios protegidos contra cierre accidental.

## Límites y trabajo pendiente antes de producción

- Correo de dominio propio: DNS/SPF/DKIM/DMARC y credenciales del proveedor no configurados. Entregas/rebotes se simulan; falta conectar y validar eventos reales del proveedor.
- Bases y privacidad son textos de prueba. Reemplazar por las versiones aprobadas por el abogado.
- Reportes no incluyen ventas totales de Ninox: requieren una fuente de ventas mensuales. Los resultados de campañas son métricas descriptivas, no atribución comercial.
- La unificación de duplicados es conservadora: la cuenta origen debe estar sin activar, sin vouchers y sin cuenta corriente ni saldos. Los demás casos requieren conciliación manual para no perder datos.
- Los borradores de mensajes/campañas son locales al navegador, no compartidos entre equipos.
- Las cuentas vinculadas desactivadas antes de este cambio requieren que administración las reactive y vuelva a desactivar para conservar el portal.
- Las imágenes son referencias visuales; la aceptación de todos los recorridos y detalles visuales corresponde al cliente. El historial anterior no permite reconstruir la atribución de campañas multiplicadoras.
- Los automáticos personalizados usan la fecha de activación en las cuentas activadas a partir de este cambio; para cuentas antiguas sin esa fecha usan la fecha de ingreso registrada, que puede corresponder a una precarga. Para eventos de compra/canje/cuenta se consideran los posteriores a la activación del automático; si se acumulan varios, se procesa el más reciente y los anteriores no quedan en cola. La inactividad de una clienta sin compras se cuenta desde su activación o, si no está registrada, desde su ingreso. El procesamiento periódico y el horario opcional dependen de la disponibilidad de la API.
- La prueba de un automático habilita su activación cuando el proveedor acepta el email (estado «Enviado»), no garantiza que haya llegado a la bandeja. La simulación en demo no sustituye una entrega real. La persistencia y reanudación del nuevo motor deben verificarse con MySQL de staging y el proveedor real.
- La persistencia y reanudación de las tandas se probaron con estado simulado; falta verificar el reinicio completo con MySQL de staging y el proveedor real de correo.
- El trabajador de vencimientos y notificaciones corre dentro de la API. Para operación real debe verificarse su disponibilidad, horario acordado y recuperación tras suspensión del servidor.
- Faltan validación de correo real de punta a punta, prueba de restauración sobre MySQL de staging y revisión completa de todos los escenarios del PDF con el cliente.

## Verificación ejecutada

```sh
node --import tsx --test tests/*.test.ts
npm run build
npm run test:changes
```

La prueba de API requiere una instancia demo recién iniciada en el puerto 4010; crea datos ficticios y activa una cuenta precargada de ejemplo. No ejecutarla contra producción. Las pruebas cubren autorización, registro/aprobación, tokens de un uso, consentimiento, duplicados, tickets, puntos, importación, fechas de reportes y restricciones de correo.

## Correo real de prueba sin dominio verificado

Configuración preparada para Resend y el Render existente:

- `RESEND_API_KEY`: clave privada de Resend con permiso de envío; nunca guardar en Git.
- `MAIL_FROM`: `Club Morowa Pruebas <onboarding@resend.dev>`.
- `MAIL_TEST_MODE`: `true`.
- `MAIL_TEST_RECIPIENT`: casilla autorizada del titular de Resend.
- `MAIL_TEST_START_AT`: fecha ISO UTC de habilitación; evita enviar la cola histórica al activar las pruebas.

En este modo los correos nuevos se dirigen exclusivamente a la casilla de pruebas, aunque el registro de la clienta tenga otra dirección. El asunto lleva `[PRUEBA MOROWA]` y el cuerpo identifica el destinatario original. Los enlaces conservan su uso único y su vencimiento. El panel de administración informa este desvío; no equivale a una entrega a la clienta. No utilizar con información de clientas reales sin autorización. Para enviar a cada clienta, verificar el dominio, cambiar el remitente y desactivar `MAIL_TEST_MODE`.
