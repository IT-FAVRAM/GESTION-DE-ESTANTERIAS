using System.Text.Json;
using Wms.Compartido;

namespace Wms.Servidor.Erp;

/// <summary>
/// Pregunta al ERP qué artículos tiene una orden de fabricación. Solo lectura.
/// Sustituye al antiguo "bridge": el servidor ya está en la misma red que el ERP.
/// </summary>
public class ClienteErp(HttpClient http, IConfiguration configuracion)
{
    private const string Ruta = "/fichajes/getControlOfProduccion?n_orden=";

    private readonly string _url = configuracion["Erp:Url"] ?? "";

    public async Task<IReadOnlyList<ArticuloErp>> ArticulosDe(string orden)
    {
        // Sin ERP configurado (desarrollo) no hay sugerencias.
        if (_url.Length == 0) return [];

        // El ERP devuelve una fila por operación: se deja un artículo por código.
        var filas = await http.GetFromJsonAsync<JsonElement[]>(_url + Ruta + Uri.EscapeDataString(orden)) ?? [];
        return [.. filas
            .Select(f => new ArticuloErp(Texto(f, "IDArticulo") ?? "", Texto(f, "DescOperacion")))
            .Where(a => a.Codigo.Length > 0)
            .DistinctBy(a => a.Codigo)];
    }

    private static string? Texto(JsonElement fila, string campo) =>
        fila.TryGetProperty(campo, out var valor) && valor.ValueKind != JsonValueKind.Null
            ? valor.ToString().Trim()
            : null;
}

public static class RutasErp
{
    public static void MapRutasErp(this WebApplication app) =>
        app.MapGet("/api/erp/ordenes/{orden}", (string orden, ClienteErp erp) =>
                erp.ArticulosDe(Etiqueta.OrdenCanonica(orden)))
            .RequireAuthorization(Permisos.Lectura);
}
