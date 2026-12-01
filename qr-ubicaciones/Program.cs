using QrUbicaciones;

var entrada = Path.Combine(AppContext.BaseDirectory, "ubicaciones.json");
var salida = args.Length > 0 ? args[0] : "QR-UBICACIONES-WMS.docx";

var ubicaciones = Ubicacion.Cargar(entrada);
Documento.Crear(salida, ubicaciones);
Console.WriteLine($"{ubicaciones.Count} QR en {Path.GetFullPath(salida)}");
