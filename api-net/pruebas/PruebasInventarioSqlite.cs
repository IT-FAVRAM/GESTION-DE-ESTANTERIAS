using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>Ubicar, mover, retirar y alertas contra un fichero SQLite real.</summary>
public sealed class PruebasInventarioSqlite : BaseSqlitePrueba
{
    [Fact]
    public async Task Ubicar_mover_y_retirar_dejan_su_historico_y_el_historico_no_se_borra()
    {
        var inventario = new InventarioSql(Bd);
        var autor = new Autor("PRUEBA\\usuario");
        var (origen, destino) = (await IdHueco("SOL", "001"), await IdHueco("SOL", "002"));

        await inventario.Ubicar(new PeticionUbicar { UbicacionId = origen, Articulo = "9118-01", Orden = "OF26-08158" }, autor);
        var stock = Assert.Single(await inventario.EnHueco(origen));
        Assert.Equal(DateTime.Today, stock.UbicadoEn.Date);

        await inventario.Mover(stock.Id, destino, autor);
        Assert.Equal(destino, Assert.Single(await inventario.Buscar("9118")).UbicacionId);
        await inventario.Retirar(stock.Id, autor);

        Assert.Empty(await inventario.Buscar("9118"));
        var historico = await inventario.Movimientos(10);
        Assert.Equal(["RETIRAR", "MOVER", "UBICAR"], historico.Select(m => m.Tipo));
        Assert.Equal("SOL 001", historico[1].Origen);
        await Assert.ThrowsAnyAsync<Exception>(() => Bd.Ejecutar("DELETE FROM Movimiento"));
    }

    [Fact]
    public async Task Ubicar_guarda_el_operario_de_Solmicro_en_stock_e_historico()
    {
        var inventario = new InventarioSql(Bd);
        var hueco = await IdHueco("SOL", "001");

        await inventario.Ubicar(new PeticionUbicar { UbicacionId = hueco, Articulo = "A1", Orden = "OF26-00001" },
            new Autor("PRUEBA\\kiosko", "007"));

        Assert.Equal("007", Assert.Single(await inventario.EnHueco(hueco)).Operario);
        Assert.Equal("007", Assert.Single(await inventario.Movimientos(5)).Operario);
    }

    [Fact]
    public async Task Solo_hay_una_alerta_abierta_por_articulo_y_orden()
    {
        var alertas = new AlertasSql(Bd);
        await alertas.Guardar(new PeticionAlerta { Texto = "Urgente", Articulo = "A1", Orden = "OF1" }, "u");
        await alertas.Guardar(new PeticionAlerta { Texto = "Muy urgente", Articulo = "A1", Orden = "OF1" }, "u");
        var alerta = Assert.Single(await alertas.Abiertas());
        Assert.Equal("Muy urgente", alerta.Texto);
        Assert.True(await alertas.Resolver(alerta.Id, "u"));
        Assert.Empty(await alertas.Abiertas());
    }
}
