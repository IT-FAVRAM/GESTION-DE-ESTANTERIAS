namespace Wms.Compartido;

public static class TiposRecogida
{
    public const string Recoger = "RECOGER";
    public const string Traer = "TRAER";
    public const string Recepcion = "RECEPCION";
    public const string BajarMaterial = "BAJAR_MATERIAL";

    public static readonly string[] Todos = [Recoger, Traer, Recepcion, BajarMaterial];
}

public static class EstadosRecogida
{
    public const string Pendiente = "PENDIENTE";
    public const string Recibida = "RECIBIDA";
    public const string Completada = "COMPLETADA";
}
