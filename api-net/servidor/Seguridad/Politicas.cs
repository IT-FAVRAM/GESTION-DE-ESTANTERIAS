using Microsoft.AspNetCore.Authentication.Negotiate;
using Microsoft.AspNetCore.Authorization;
using Wms.Compartido;

namespace Wms.Servidor.Seguridad;

public static class Politicas
{
    /// <summary>
    /// Inicio de sesión de Windows y una política por permiso.
    /// Por defecto todo exige estar identificado: lo que no se permite, se deniega.
    /// </summary>
    public static void AddSeguridadWms(this IServiceCollection servicios)
    {
        servicios.AddSingleton<GruposAd>();
        servicios.AddSingleton<Acceso>();
        servicios.AddAuthentication(NegotiateDefaults.AuthenticationScheme).AddNegotiate();

        var autorizacion = servicios.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

        foreach (var permiso in Permisos.Todos)
            autorizacion.AddPolicy(permiso, politica => politica.AddRequirements(new RequierePermiso(permiso)));

        servicios.AddSingleton<IAuthorizationHandler, ComprobadorPermiso>();
    }
}

public record RequierePermiso(string Permiso) : IAuthorizationRequirement;

public class ComprobadorPermiso(GruposAd grupos) : AuthorizationHandler<RequierePermiso>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext contexto, RequierePermiso requisito)
    {
        if (grupos.Tiene(contexto.User, requisito.Permiso))
            contexto.Succeed(requisito);

        return Task.CompletedTask;
    }
}
