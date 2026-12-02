using Microsoft.Extensions.Logging.Abstractions;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>Arranque de la base SQLite: catálogo de huecos, esquema y búsquedas.</summary>
public sealed class PruebasSqlite : BaseSqlitePrueba
{
    [Fact]
    public async Task Arranque_carga_460_huecos_y_repetirlo_no_duplica()
    {
        await Iniciar();
        Assert.Equal(460, await Bd.Uno<int>("SELECT COUNT(*) FROM Ubicacion WHERE Activa = 1"));
        var tipos = (await Bd.Lista<(string Tipo, long N)>("SELECT Tipo, COUNT(*) FROM Ubicacion GROUP BY Tipo"))
            .ToDictionary(t => t.Tipo, t => t.N);
        Assert.Equal(new Dictionary<string, long>
        {
            ["NORMAL"] = 404, ["URGENTE"] = 20, ["REPROCESO"] = 22, ["ALUMINIO"] = 10, ["SUELO"] = 2, ["REVISION"] = 2,
        }, tipos);
        Assert.Equal(32, await Bd.Uno<int>("SELECT COUNT(*) FROM Ubicacion WHERE Estanteria IN ('MT1', 'MT2')"));
    }

    [Fact]
    public async Task Una_base_de_un_esquema_anterior_hace_parar_el_arranque()
    {
        await Bd.Ejecutar("DROP TABLE Stock; CREATE TABLE Stock (Id INTEGER PRIMARY KEY, Operario INTEGER) STRICT;");
        var inicio = new InicioBaseDatos(Bd, Catalogo, NullLogger<InicioBaseDatos>.Instance);

        await Assert.ThrowsAsync<InvalidOperationException>(() => inicio.StartAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Una_base_con_coste_decimal_o_de_version_nueva_hace_parar_el_arranque()
    {
        var inicio = new InicioBaseDatos(Bd, Catalogo, NullLogger<InicioBaseDatos>.Instance);
        await Bd.Ejecutar("DROP TABLE Stock; CREATE TABLE Stock (Id INTEGER PRIMARY KEY, Coste REAL) STRICT;");
        await Assert.ThrowsAsync<InvalidOperationException>(() => inicio.StartAsync(CancellationToken.None));
        await Bd.Ejecutar($"DROP TABLE Stock; PRAGMA user_version = {InicioBaseDatos.VersionEsquema + 1}");
        await Assert.ThrowsAsync<InvalidOperationException>(() => inicio.StartAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Arranque_marca_la_version_y_el_coste_se_guarda_en_centimos()
    {
        await Iniciar();
        Assert.Equal(InicioBaseDatos.VersionEsquema, await Bd.Uno<int>("PRAGMA user_version"));
        var inventario = new InventarioSql(Bd);
        var hueco = await IdHueco("CAL", "031");
        await inventario.Ubicar(new PeticionUbicar { UbicacionId = hueco, Articulo = "A1", CosteUnitario = 12.345m },
            new Autor("PRUEBA\\usuario"));
        Assert.Equal(1235, await Bd.Uno<long>("SELECT CosteCentimos FROM Stock"));
        Assert.Equal(12.35m, (await inventario.EnHueco(hueco)).Single().CosteUnitario);
    }

    [Fact]
    public async Task Los_huecos_devuelven_sus_marcas_como_booleanos()
    {
        var huecos = await new FabricaSql(Bd, Catalogo).Huecos("CAL");

        Assert.Equal(22, huecos.Count(h => h.EsReproceso));
        Assert.Equal(2, huecos.Count(h => h.EsRevision));
    }

    [Fact]
    public async Task Buscar_trata_el_porcentaje_como_texto()
    {
        var inventario = new InventarioSql(Bd);
        await inventario.Ubicar(new PeticionUbicar { UbicacionId = await IdHueco("SOL", "001"), Articulo = "ABC" },
            new Autor("PRUEBA\\usuario"));
        Assert.Empty(await inventario.Buscar("%"));
        Assert.Single(await inventario.Buscar("abc"));
    }
}
