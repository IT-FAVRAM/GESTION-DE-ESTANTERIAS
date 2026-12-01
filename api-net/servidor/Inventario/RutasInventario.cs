using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Inventario;

public static class RutasInventario
{
    private const int LineasHistorico = 300;
    private const int MinimoBusqueda = 3;

    public static void MapRutasInventario(this WebApplication app)
    {
        var lectura = app.MapGroup("/api").RequireAuthorization(Permisos.Lectura);

        lectura.MapGet("/estanterias", (IFabrica fabrica) => fabrica.Estanterias());
        lectura.MapGet("/estanterias/{codigo}/huecos", (string codigo, IFabrica fabrica) => fabrica.Huecos(codigo));
        lectura.MapGet("/movimientos", (IInventario inventario) => inventario.Movimientos(LineasHistorico));
        lectura.MapGet("/buscar", (string texto, IInventario inventario) => texto.Trim().Length < MinimoBusqueda
            ? throw ErrorNegocio.Invalido($"Escribe al menos {MinimoBusqueda} caracteres.")
            : inventario.Buscar(texto.Trim()));
        lectura.MapGet("/huecos/{id:int}/existencias", ExistenciasDe);

        // Quién puede operar en cada sección lo decide ServicioInventario; el operario sale de Solmicro.
        var operar = lectura.MapGroup("/inventario");
        operar.MapPost("/ubicar", (PeticionUbicar p, ClaimsPrincipal u, ServicioInventario s) => s.Ubicar(u, p));
        operar.MapPost("/retirar", (PeticionRetirar p, ClaimsPrincipal u, ServicioInventario s) => s.Retirar(u, p));
        operar.MapPost("/mover", (PeticionMover p, ClaimsPrincipal u, ServicioInventario s) => s.Mover(u, p));
    }

    public static void MapRutasPosiblesRetiradas(this WebApplication app) =>
        app.MapGet("/api/posibles-retiradas", (ITrabajo trabajo) => trabajo.PosiblesRetiradas())
            .RequireAuthorization(Permisos.Administrar);

    // El coste de los reprocesos solo lo ven Calidad y administración.
    private static async Task<IEnumerable<Existencia>> ExistenciasDe(
        int id, ClaimsPrincipal usuario, IInventario inventario, Acceso acceso)
    {
        var existencias = await inventario.EnHueco(id);
        var sesion = await acceso.SesionDe(usuario);

        return sesion.VeCostes ? existencias : existencias.Select(e => e with { CosteUnitario = null });
    }
}
