using Wms.Servidor.Fabrica;

namespace Wms.Servidor.Sql;

/// <summary>
/// Al arrancar: crea las tablas que falten y copia los huecos de fabrica.json.
/// Un hueco nuevo entra con su tipo inicial; en uno existente solo se actualiza el dibujo
/// (el tipo y la nota los cambia una persona). Los que ya no están en el catálogo se desactivan.
/// </summary>
public class InicioBaseDatos(BaseDatos bd, CatalogoFabrica catalogo, ILogger<InicioBaseDatos> registro) : IHostedService
{
    private const string Copiar = """
        INSERT INTO Ubicacion (Estanteria, Seccion, Codigo, Bloque, TituloBloque, Fila, Columna, Tipo, Activa)
        VALUES (@Estanteria, @Seccion, @Codigo, @Bloque, @TituloBloque, @Fila, @Columna, @Tipo, 1)
        ON CONFLICT (Estanteria, Codigo) DO UPDATE SET
            Seccion = excluded.Seccion, Bloque = excluded.Bloque, TituloBloque = excluded.TituloBloque,
            Fila = excluded.Fila, Columna = excluded.Columna, Activa = 1
        """;

    public async Task StartAsync(CancellationToken cancelacion)
    {
        if (catalogo.Huecos.Count == 0)
            throw new InvalidOperationException("fabrica.json no tiene huecos: no se arranca para no desactivar la fábrica.");
        Directory.CreateDirectory(Path.GetDirectoryName(bd.Ruta)!);
        await bd.ActivarWal();

        // Una base del esquema anterior (operario numérico) no se migra sola: mejor parar que fallar a medias.
        var antiguo = await bd.Uno<int>("SELECT COUNT(*) FROM pragma_table_info('Stock') WHERE name = 'Operario' AND type = 'INTEGER'");
        if (antiguo > 0)
            throw new InvalidOperationException("La base wms.db es de un esquema anterior: haz copia (VACUUM INTO) y migra o bórrala.");

        using var lector = new StreamReader(typeof(InicioBaseDatos).Assembly
            .GetManifestResourceStream("Wms.Servidor.Sql.Esquema.sql")!);
        await bd.Ejecutar(await lector.ReadToEndAsync(cancelacion));

        await bd.Ejecutar(Copiar, catalogo.Huecos.Select(h => new
        {
            h.Estanteria, Seccion = h.SeccionCodigo, h.Hueco.Codigo, h.Hueco.Bloque, h.Hueco.TituloBloque,
            h.Hueco.Fila, h.Hueco.Columna, Tipo = CatalogoFabrica.TipoInicial(h.Hueco),
        }));

        var claves = catalogo.Huecos.Select(h => h.Estanteria + "|" + h.Hueco.Codigo).ToList();
        // Un hueco que sale del catálogo se desactiva solo si está vacío; con stock sigue visible y se avisa.
        var retirados = await bd.Ejecutar("""
            UPDATE Ubicacion SET Activa = 0
            WHERE Activa = 1 AND Estanteria || '|' || Codigo NOT IN @claves
              AND NOT EXISTS (SELECT 1 FROM Stock s WHERE s.UbicacionId = Ubicacion.Id)
            """, new { claves });
        var conStock = await bd.Lista<string>(
            "SELECT Estanteria || ' ' || Codigo FROM Ubicacion WHERE Activa = 1 AND Estanteria || '|' || Codigo NOT IN @claves",
            new { claves });
        if (conStock.Count > 0)
            registro.LogWarning("Huecos fuera del catálogo que siguen activos por tener stock: {Huecos}", string.Join(", ", conStock));
        registro.LogInformation("Base WMS lista: {Huecos} huecos del catálogo, {Retirados} desactivados.",
            claves.Count, retirados);
    }

    public Task StopAsync(CancellationToken cancelacion) => Task.CompletedTask;
}
