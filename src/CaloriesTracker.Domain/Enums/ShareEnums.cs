using System.Text.Json.Serialization;

namespace CaloriesTracker.Domain.Enums;

[JsonConverter(typeof(JsonStringEnumConverter<SharePermission>))]
public enum SharePermission
{
    /// <summary>Voir les journées, pesées, objectifs et statistiques.</summary>
    Read,
    /// <summary>Voir, et aussi saisir ou supprimer des journées et des pesées.</summary>
    ReadWrite
}

[JsonConverter(typeof(JsonStringEnumConverter<ShareStatus>))]
public enum ShareStatus
{
    Pending,
    Accepted
}
