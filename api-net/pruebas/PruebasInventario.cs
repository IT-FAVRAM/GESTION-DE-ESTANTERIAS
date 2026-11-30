using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Seguridad;

namespace Wms.Pruebas;

public class PruebasInventario
{
    private readonly Escenario _e = new();
    private readonly ClaimsPrincipal _carretillero = Escenario.Usuario("Carretilleros");

    private Task Ubicar(string hueco, int? cantidad = null) => _e.Inventario.Ubicar(_carretillero,
        new PeticionUbicar { UbicacionId = _e.Hueco(hueco), Articulo = " cl347 ", Orden = "of26-412", Cantidad = cantidad });

    [Fact]
    public async Task Ubicar_guarda_el_articulo_limpio_y_deja_historico()
    {
        await Ubicar("SOL 020");

        var existencia = Assert.Single(_e.Almacen.Existencias);
        Assert.Equal(("CL347", "OF26-00412"), (existencia.Articulo, existencia.Orden));
        Assert.Equal("UBICAR", Assert.Single(_e.Almacen.Movimientos).Tipo);
    }

    [Fact]
    public async Task Retirar_vacia_el_hueco_y_deja_historico()
    {
        await Ubicar("SOL 020");
        var id = _e.Almacen.Existencias[0].Id;

        await _e.Inventario.Retirar(_carretillero, new PeticionRetirar { ExistenciaId = id });

        Assert.Empty(_e.Almacen.Existencias);
        Assert.Equal(["UBICAR", "RETIRAR"], _e.Almacen.Movimientos.Select(m => m.Tipo));
        await Assert.ThrowsAsync<ErrorNegocio>(
            () => _e.Inventario.Retirar(_carretillero, new PeticionRetirar { ExistenciaId = id }));
    }

    [Fact]
    public async Task Mover_cambia_el_hueco_y_anota_origen_y_destino()
    {
        await Ubicar("SOL 020");
        var peticion = new PeticionMover { ExistenciaId = _e.Almacen.Existencias[0].Id, DestinoId = _e.Hueco("PIN 001") };

        await _e.Inventario.Mover(_carretillero, peticion);

        Assert.Equal(_e.Hueco("PIN 001"), _e.Almacen.Existencias[0].UbicacionId);
        var movimiento = _e.Almacen.Movimientos[^1];
        Assert.Equal(("SOL 020", "PIN 001"), (movimiento.Origen, movimiento.Destino));
    }

    [Fact]
    public async Task Un_hueco_de_reproceso_exige_cantidad()
    {
        var error = await Assert.ThrowsAsync<ErrorNegocio>(() => Ubicar("CAL 001"));
        Assert.Equal(400, error.Estado);

        await Ubicar("CAL 001", cantidad: 12);
        Assert.Equal(12, _e.Almacen.Existencias[0].Cantidad);
    }

    [Fact]
    public async Task No_se_mueve_entre_reproceso_y_hueco_normal()
    {
        await Ubicar("CAL 001", cantidad: 5);
        var peticion = new PeticionMover { ExistenciaId = _e.Almacen.Existencias[0].Id, DestinoId = _e.Hueco("CAL 030") };

        await Assert.ThrowsAsync<ErrorNegocio>(() => _e.Inventario.Mover(_carretillero, peticion));
    }
}
