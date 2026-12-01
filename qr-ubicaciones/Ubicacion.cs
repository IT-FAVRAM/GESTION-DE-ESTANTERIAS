using System.Text.Json;

namespace QrUbicaciones;

public record Ubicacion(string Estanteria, string Nombre, string Codigo)
{
    public string Contenido => $"UB:{Estanteria}/{Codigo}";

    public static List<Ubicacion> Cargar(string ruta)
    {
        using var json = JsonDocument.Parse(File.ReadAllText(ruta));
        return json.RootElement.EnumerateArray()
            .SelectMany(e => e.GetProperty("posiciones").EnumerateArray().Select(p => new Ubicacion(
                e.GetProperty("codigo").GetString()!,
                e.GetProperty("nombre").GetString()!,
                p.GetString()!)))
            .ToList();
    }
}
