using Microsoft.Extensions.Logging.Abstractions;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Sql;
using static Wms.Pruebas.ErpFalso;

namespace Wms.Pruebas;

/// <summary>Una pieza que sigue en su hueco aunque la OF se fichó después: puede que se la llevaran.</summary>
public sealed class PruebasPosiblesRetiradas : BaseSqlitePrueba
{
    private readonly ErpFalso _erp = new();

    [Fact]
    public async Task Pieza_en_el_hueco_con_la_OF_fichada_despues_se_marca_como_posible_retirada()
    {
        var trabajo = new TrabajoSql(Bd, new ActualizaTrabajo(Bd, _erp), NullLogger<TrabajoSql>.Instance);
        var hueco = await IdHueco("SOL", "001");
        await new InventarioSql(Bd).Ubicar(
            new PeticionUbicar { UbicacionId = hueco, Articulo = "A1", Orden = "OF26-00001" }, new Autor("k"));

        _erp.Fichajes.Add(Fichar(1, "031", DateTime.Now.AddHours(-5), DateTime.Now.AddHours(-4)));   // antes de ubicar
        await trabajo.DeOrden("OF26-00001");
        Assert.Empty(await trabajo.PosiblesRetiradas());

        _erp.Fichajes.Add(Fichar(2, "067", DateTime.Now.AddMinutes(10), null));   // después de ubicar
        await new ActualizaTrabajo(Bd, _erp).Actualizar(["OF26-00001"]);

        var aviso = Assert.Single(await trabajo.PosiblesRetiradas());
        Assert.Equal("067", aviso.Operario);
        Assert.Equal("SOL 001", aviso.Hueco);
    }
}
