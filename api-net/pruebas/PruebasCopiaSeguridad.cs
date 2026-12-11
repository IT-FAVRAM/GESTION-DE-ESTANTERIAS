using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

public sealed class PruebasCopiaSeguridad : BaseSqlitePrueba
{
    private readonly string _destino = Path.Combine(Path.GetTempPath(), "wms-copia-" + Guid.NewGuid().ToString("N"));

    [Fact]
    public async Task La_copia_tiene_los_mismos_datos_y_no_deja_ficheros_parciales()
    {
        await new InventarioSql(Bd).Ubicar(new PeticionUbicar { UbicacionId = await IdHueco("SOL", "001"), Articulo = "ABC" },
            new Autor("PRUEBA\\usuario"));

        var copia = await CopiaSeguridad.Hacer(Bd, _destino, 14, new DateTime(2026, 12, 2, 2, 0, 0));

        Assert.Equal("wms-20261202-020000.db", Path.GetFileName(copia));
        Assert.Equal("ok", await BaseDatos.Comprobar(copia));
        Assert.Empty(Directory.GetFiles(_destino, "*.parcial"));
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_destino, true);
    }

    [Fact]
    public async Task Borra_las_copias_antiguas_y_solo_las_que_son_copias()
    {
        Directory.CreateDirectory(_destino);
        var vieja = Path.Combine(_destino, "wms-20260101-020000.db");
        var ajena = Path.Combine(_destino, "notas.db");
        foreach (var f in new[] { vieja, ajena }) { File.WriteAllText(f, "x"); File.SetLastWriteTime(f, new DateTime(2026, 1, 1)); }

        await CopiaSeguridad.Hacer(Bd, _destino, 14, new DateTime(2026, 12, 2, 2, 0, 0));

        Assert.False(File.Exists(vieja));
        Assert.True(File.Exists(ajena));
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_destino, true);
    }

    [Theory]
    [InlineData(1, 30, 2, 0, 0, 0, 30)]    // antes de la hora: hoy
    [InlineData(3, 0, 2, 0, 0, 23, 0)]     // ya pasada: mañana
    public void Espera_hasta_la_proxima_hora(int h, int m, int hh, int mm, int ss, int esperaH, int esperaM)
    {
        var espera = CopiaNocturna.HastaLaProxima(new TimeSpan(hh, mm, ss), new DateTime(2026, 12, 2, h, m, 0));
        Assert.Equal(new TimeSpan(esperaH, esperaM, 0), espera);
    }
}
