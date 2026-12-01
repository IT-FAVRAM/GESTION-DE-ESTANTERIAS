using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public partial class TrabajoSql(BaseDatos bd, ActualizaTrabajo actualiza, ILogger<TrabajoSql> registro) : ITrabajo
{
    private const int HorasFichajeAbierto = 16;   // un fichaje abierto más viejo es un olvido, no trabajo en curso
    private static readonly TimeSpan EsperaMaxima = TimeSpan.FromSeconds(4);   // el kiosko no espera más al ERP
    private static readonly TimeSpan SinFichajesRecordado = TimeSpan.FromMinutes(5);

    [GeneratedRegex(@"^OF\d{2}-\d{4,6}$")]
    private static partial Regex FormatoOrden();

    private readonly ConcurrentDictionary<string, DateTime> _sinFichajesHasta = new();

    public async Task<Trabajador?> DeOrden(string orden)
    {
        var trabajador = await Leer(orden);
        if (trabajador is not null || !FormatoOrden().IsMatch(orden)) return trabajador;
        if (_sinFichajesHasta.TryGetValue(orden, out var hasta) && hasta > DateTime.Now) return null;

        // OF nueva en las estanterías: se lee de Solmicro ahora, con límite de tiempo y recordando si no hay nada.
        try
        {
            using var limite = new CancellationTokenSource(EsperaMaxima);
            await actualiza.Actualizar([orden], limite.Token);
        }
        catch (Exception error)
        {
            registro.LogWarning("No se pudo leer el operario de Solmicro: {Tipo}.", error.GetType().Name);
        }
        trabajador = await Leer(orden);
        if (trabajador is null) _sinFichajesHasta[orden] = DateTime.Now + SinFichajesRecordado;
        return trabajador;
    }

    private async Task<Trabajador?> Leer(string orden)
    {
        var desde = ActualizaTrabajo.Texto(DateTime.Now.AddHours(-HorasFichajeAbierto));
        var abierto = await bd.Uno<Trabajador>("""
            SELECT Operario, 0 AS Aproximado FROM Trabajo
            WHERE Orden = @orden AND Fin IS NULL AND Inicio >= @desde
            ORDER BY Inicio DESC, Id DESC LIMIT 1
            """, new { orden, desde });
        return abierto ?? await bd.Uno<Trabajador>("""
            SELECT Operario, 1 AS Aproximado FROM Trabajo
            WHERE Orden = @orden ORDER BY COALESCE(Fin, Inicio) DESC, Id DESC LIMIT 1
            """, new { orden });
    }

    // Un artículo que sigue en su hueco, pero la OF se fichó después de ubicarlo: puede que se lo llevaran.
    // Se mira solo el último fichaje de la OF (con desempate por Id) y debe ser posterior a la ubicación.
    public Task<IReadOnlyList<PosibleRetirada>> PosiblesRetiradas() => bd.Lista<PosibleRetirada>("""
        SELECT s.Id AS ExistenciaId, s.Articulo, s.Orden, u.Estanteria || ' ' || u.Codigo AS Hueco,
               s.Fecha AS UbicadoEn, t.Operario, t.Operacion, t.Centro, t.Inicio AS FichadoEn
        FROM Stock s
        JOIN Ubicacion u ON u.Id = s.UbicacionId
        JOIN Trabajo t ON t.Id = (SELECT t2.Id FROM Trabajo t2 WHERE t2.Orden = s.Orden
                                  ORDER BY t2.Inicio DESC, t2.Id DESC LIMIT 1)
        WHERE s.Orden <> '' AND t.Inicio > s.Fecha
        ORDER BY t.Inicio DESC
        LIMIT 200
        """);
}
